# api-catalog-domain

`@shelvio/api/catalog/domain` (`scope:api`, `type:domain`): the Catalog module's domain operations (ADR-0001). Items, with their per-type details. Plain TypeScript with Drizzle persistence inside and no Nest imports, so the REST adapter (`@shelvio/api/catalog/feature`) and the later MCP server call the same code.

Catalog owns the `items`, `book_details`, `vinyl_details`, `creators`, `item_credits`, `genres`, `item_genres`, `shelves`, `tags` and `item_tags` tables in `@shelvio/api/db`; no other module touches them, and only migrations write `genres`. Before every operation it asks Collections & Access (`Collections`) whether the actor may act in the item's collection. Media (`Media`) owns the images; Catalog only points items at them (see "Cover and photo").

## Operations

`new Catalog({ db, collections, clock, media, lookup })`, where `lookup` is Metadata Lookup's `Lookup` (only `getCandidate` is used):

- `createItem(actor, collectionId, input)` → `Item`. Needs `item:edit`. Inserts the `items` row and the details row of its type in one transaction (ADR-0002). `input` is `CreateItem` as parsed by its contract: only the type, the title and the ownership status are required, every other field is `null` when empty. The ISBN may be typed as ISBN-10 or ISBN-13, with hyphens or spaces; it is stored as ISBN-13, and one that isn't a valid ISBN throws `ValidationFailed('item.invalidIsbn', { field: 'isbn' })`. Sets `created_by_user_id` and `updated_by_user_id`, and builds `search_text`. Writes the credits (see "Credits"), the genres (see "Genres"), the shelf and the tags (see "Shelves and tags"). `fromCandidate` names the candidate the item was prefilled from (see "Saving from a candidate").
- `getItem(actor, id)` → `Item`. Needs `collection:view`. The `purchase` field (price and date) is there only when `canSeePurchaseDetails` allows it, and then whatever the ownership status, so a kept value comes back when a wanted item becomes owned again.
- `updateItem(actor, id, input)` → `Item`. Needs `item:edit`. `input` is `UpdateItem`, the shape of `CreateItem`: it replaces every editable field of the `items` row, its details row, its credits, its genres, its shelf and its tags in one transaction, so a field left out becomes empty. The item type and collection never change: an `itemType` other than the item's throws `ValidationFailed('common.invalid', { field: 'itemType' })`. External IDs stay. Bumps `updated_at` and `updated_by_user_id`, and rebuilds `search_text`.
- `markOwned(actor, id, input)`. Needs `item:edit`. "Mam to": a wanted item becomes owned with the purchase price and date as sent (empty clears what was kept); the priority stays stored; bumps `updated_*`. `Conflict` `item.notWanted` for an owned item, also when a concurrent "Mam to" won.
- `moveItem(actor, id, { collectionId })`. Needs `item:edit` in the item's collection and in the target. "Przenieś": the item moves to the target in one transaction; the shelf is cleared, the tags are matched by name whatever its case among the target's tags and missing ones are created there; genres, credits, pictures, rating, status, priority, purchase details and notes stay (`search_text` holds nothing of the collection, so it stays too). Bumps `updated_*`. `ValidationFailed('item.moveToSameCollection', { field: 'collectionId' })` for the item's own collection; `NotFound` for a target the actor can't see, and when the item was deleted or moved meanwhile.
- `deleteItem(actor, id)`. Needs `item:edit`. Soft delete (ADR-0003): sets `deleted_at` (from the clock) and `deleted_by_user_id`; the details row stays. From then on every operation treats the item as unknown.
- `setPhoto(actor, id, { imageId })` → `Item`. Needs `item:edit`. See "Cover and photo".
- `removePhoto(actor, id)` → `Item`. Needs `item:edit`. See "Cover and photo".
- `findDuplicates(actor, { isbn13?, discogsReleaseId?, musicbrainzReleaseId? }, excludeItemId?)` → `Duplicate[]`. The items that are the same edition, in the collections where the actor may edit items (`listCollectionsWhere(actor, 'item:edit')`): books by ISBN-13, records by Discogs or MusicBrainz release ID, an item matching any of the IDs given; never by title or barcode. Owned items first; deleted items, items of deleted collections and `excludeItemId` left out; none without an ID.
- `listGenres(itemType)` → `Genre[]`. The genre picker's list: the type's genres in order, without retired ones. Genres belong to no collection, so it asks nobody.
- `listShelves(actor, collectionId)` / `listTags(actor, collectionId)` → `OrganisationList`. Needs `collection:view` (the item form lists them too). The collection's shelves or tags in Polish alphabetical order, each with the number of its items that are not deleted.
- `createShelf(actor, collectionId, { name })` / `createTag(…)` → `Shelf` / `Tag`, `renameShelf(actor, id, { name })` / `renameTag(…)`, `deleteShelf(actor, id)` / `deleteTag(…)`. Need `organisation:manage`. See "Shelves and tags".
- `listCollectionItems(actor, collectionId, { cursor? })` → `CollectionItemsPage`. Needs `collection:view`. The temporary collection list until `mvp-browse`: id, type, title, the first creator's name, the cover and the photo, newest first, 50 per page; pass the previous page's `nextCursor` for the next one.

An unknown item, an id that isn't a UUID, a deleted item and an item in someone else's or a deleted collection all give `NotFound('common.notFound')`. No response carries `created_by_user_id`, `updated_by_user_id` or `deleted_by_user_id` (ticket 21).

## Item types

Each item type has its own file in `src/lib/details/` (`book-details.ts`, `vinyl-details.ts`). Each one implements `ItemTypeDetails`: `prepare` turns what the person typed into the details row (to `insert` for a new item or `update` for an edit) and its searchable values, and `load` reads the row back as the `Item`'s details and external IDs. `Catalog` picks the type's implementation with a `switch` on `itemType` (`prepareDetails`, `loadDetails`). `getItem` reads the `items` row first and then only its own type's table, so a new type adds no joins.

To add a type, do this in each layer:

- in `@shelvio/shared/contracts`, add its file beside `items/book.ts`, and add it to `CreateItem` and `Item`;
- in `@shelvio/api/db`, add its table beside `schema/catalog/book-details.ts`;
- in this library, add its file here, and add a `case` to both switches.

The compiler points at any switch that is missing the new type.

## Credits

`CreateItem.credits` lists the item's credits in the printed order, each `{ creatorId, role }` (an existing creator) or `{ newCreator: { name, sortName? }, role }` (the form's "Utwórz „…”", which always creates a new creator, whatever creators share the name). The contract normalises names: Unicode NFC, trimmed, whitespace runs collapsed. Before anything is written Catalog refuses a role the item type doesn't credit (`CREDIT_ROLES`: a book credits `author` and `translator`, a vinyl record `artist`) with `ValidationFailed('item.roleNotAllowed', { field: 'credits', index, role })`, and the same creator twice with `ValidationFailed('item.creatorCreditedTwice', { field: 'credits', creatorId })`. An unknown `creatorId` is `ValidationFailed('common.invalid', { field: 'credits' })`. Credits are stored with `position` from 0 in the given order and replaced as a whole on every edit; `Item.credits` reads them back in that order. Users never rename creators.

A credit may also be `{ candidateCreator: { name, sortName?, sourceKey? }, role }`, a creator of the candidate the item is saved from, matched on save rather than created: by its source ID (Open Library author key, Discogs artist ID, MusicBrainz artist ID, by the candidate's source) when the full candidate read again carries that `sourceKey`, so a client can't claim someone else's ID; else by its exact name, normalised and folded (case and diacritics ignored), against a creator's name or sort name, the oldest match winning. A name match with a different ID from the same source is someone else: a new creator is created with the candidate's ID. A name match lacking that ID gets it. No match creates a new creator silently, with the candidate's sort name and ID. Candidate credits are resolved in order, so two of one name never create two creators, and a creator a candidate credit resolves to that is already credited is refused, like one sent twice, with `ValidationFailed('item.creatorCreditedTwice', { field: 'credits', creatorId })`; nothing is written.

`creators.search_text` is the name and the sort name, folded like `items.search_text`, one per line, so a search matches within either but never across the two.

## Genres

Each item type has a fixed, flat list of genres (map ticket 06: 20 for vinyl records, 28 for books), seeded and changed only by migrations. `CreateItem.genreIds` lists the item's genres, any number or none; the contract counts a genre given twice once. Catalog refuses a genre from another type's list with `ValidationFailed('item.genreWrongType', { field: 'genreIds', genreId })` and an unknown id with `ValidationFailed('common.invalid', { field: 'genreIds' })`, before anything is written. A retired genre is accepted, so an edit can keep what the item has. Genres are replaced as a whole on every edit; `Item.genres` reads them back as `{ id, slug, name }` in their list's order, retired ones included. Genres are not part of `search_text`.

## Shelves and tags

Each collection has its own shelves and tags (`src/lib/organisation.ts`: one `Organisation` class, given the `SHELF` or `TAG` kind). Names are trimmed, 1–50 characters (`ValidationFailed('common.invalid', { field: 'name' })` otherwise), and unique in the collection ignoring case: the unique index on `(collection_id, lower(name))` refuses a duplicate, which Catalog turns into `Conflict('shelf.nameTaken' | 'tag.nameTaken', { field: 'name' })`. Renaming an entry to its own name in another case is allowed. Shelves and tags are hard-deleted (ADR-0003): the database sets `items.shelf_id` to NULL or drops the `item_tags` rows, so the items' `updated_at` and `updated_by_user_id` don't move. An unknown id, one that isn't a UUID and an entry in someone else's or a deleted collection give `NotFound('common.notFound')`.

`CreateItem.shelfId` (or `null`) and `CreateItem.tagIds` (any number; a tag given twice counts once) must belong to the item's collection: Catalog refuses another collection's with `ValidationFailed('organisation.otherCollection', { field: 'shelfId', shelfId })` or `{ field: 'tagIds', tagId }`, and an unknown id with `ValidationFailed('common.invalid', { field: 'shelfId' | 'tagIds' })`, before anything is written. Both are replaced on every edit. `Item.shelf` is `{ id, name }` or `null`; `Item.tags` lists `{ id, name }` in Polish alphabetical order. Neither is part of `search_text`.

## Saving from a candidate

`CreateItem.fromCandidate` is a candidate reference (`source:sourceId`, ticket 22). The item's fields are what the client sent, never rebuilt from the source (ADR-0004). From the reference Catalog always stores the source's own ID column (`bn_record_id`, `openlibrary_edition_id`, `discogs_release_id`, `musicbrainz_release_id`; e-ISBN has none); a reference to a source of the other item type, or whose ID the column can't hold, is `ValidationFailed('common.invalid', { field: 'fromCandidate' })`. Before the transaction it reads the full candidate again (`Lookup.getCandidate`) for the extra IDs (Open Library work, Discogs master, MusicBrainz release group) and the creators' source IDs; if that fails, the item is saved with the reference's own ID only (`from-candidate.ts`). Then, still before the transaction, it copies the candidate's cover (`cover.ts`): `Lookup.findCover` says where it is and `Media.storeCoverFromUrl` stores it. Nothing about it can stop the save: when no source has a cover, or finding or fetching it fails or takes too long, the item is saved without one. The request carries only the reference, never an image URL.

## Cover and photo

`items.cover_image_id` and `items.photo_image_id` point at Media's `images`. `Item.cover` and `Item.photo` (and the same fields of each list row) are `{ thumbUrl, largeUrl, width, height }` or `null`, read with `Media.pictures`. The cover comes from a metadata source when the item is saved from a candidate (above), and the person never changes it.

The photo is the person's own, uploaded first with `POST /images/photos`. `createItem` links `input.photoImageId`, and `setPhoto` links `imageId` in place of the item's photo. Both refuse, with `ValidationFailed('image.notLinkable', { imageId })`, an image that isn't a photo the actor uploaded (`Media.assertOwnPhoto`) and a photo another item has, deleted items included: the partial unique index on `items.photo_image_id` refuses the write, so two people linking one photo at once can't both win. Setting the item's own photo again changes nothing but `updated_*`. `removePhoto` unlinks it. Replacing or removing only unlinks the old image; its files stay until the orphan sweep (ticket 10). A photo the sweep removed between `Media.assertOwnPhoto` and the write fails on the foreign key `items_photo_image_id_images_id_fk`, which also becomes `image.notLinkable`.

`catalogImageReferences` implements Media's `ImageReferences` port for that sweep: which of the given images some item points at as its cover or photo, read in the sweep's transaction. Every item row counts, soft-deleted items and items of soft-deleted collections included (ADR-0003); only a hard delete lets an image go. `setPhoto` and `removePhoto` bump `updated_*`; `updateItem` and `moveItem` keep both pictures.

## `search_text`

`items.search_text` is the item's title, subtitle, series, publisher, ISBN-13, label, catalogue number, barcode and its credited creators' names and sort names, lowercased, without diacritics (ł → l, as Postgres' `unaccent`) and joined by spaces. Catalog writes it on every change; nothing reads it until `mvp-browse` adds search.

## Tests

Integration tests against a real Postgres (Testcontainers) through the operations (`from-candidate.spec.ts` with fake metadata sources), and unit tests for the folding of `search_text`. Run `nx test api-catalog-domain` with Docker running.
