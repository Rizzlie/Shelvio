import type { Clock } from '@shelvio/api/clock';
import type { Collections } from '@shelvio/api/collections/domain';
import { creators, type Database, itemCredits, items } from '@shelvio/api/db';
import { Conflict, NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import type { Media } from '@shelvio/api/media/domain';
import {
  type Collection,
  COLLECTION_ITEMS_PAGE_SIZE,
  type CollectionItemsPage,
  type CreateItem,
  type Creator,
  type Duplicate,
  type EditionIds,
  type Genre,
  type Item,
  type ItemType,
  type MarkOwned,
  type MoveItem,
  type OrganisationList,
  type Picture,
  type SaveOrganisationEntry,
  type SetPhoto,
  type Shelf,
  type Tag,
  type UpdateItem,
} from '@shelvio/shared/contracts';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import {
  checkCredits,
  loadCredits,
  type ResolvedCredit,
  resolveCredits,
  searchCreators,
  writeCredits,
} from './credits';
import { BOOK_DETAILS } from './details/book-details';
import type { ItemDetails, PreparedDetails } from './details/item-type-details';
import { VINYL_DETAILS } from './details/vinyl-details';
import { findDuplicates } from './duplicates';
import { copyCover } from './cover';
import { type CandidateReader, fromCandidate } from './from-candidate';
import { checkGenres, listGenres, loadGenres, writeGenres } from './genres';
import {
  checkOrganisation,
  loadShelf,
  loadTags,
  matchTags,
  Organisation,
  SHELF,
  TAG,
  writeTags,
} from './organisation';
import { linkingPhoto } from './photo';
import { searchText } from './search-text';

export interface CatalogDependencies {
  db: Database;
  /** Asked before every operation whether the actor may do it in the collection. */
  collections: Collections;
  /** When an item was deleted. */
  clock: Clock;
  /** Checks photos before they are linked, stores covers, and gives the URLs of both. */
  media: Media;
  /** Reads the candidate an item is saved from again, for its source IDs and its cover. */
  lookup: CandidateReader;
}

type ItemRow = typeof items.$inferSelect;

/** An unknown, deleted or inaccessible item: the caller can't tell which. */
const notFound = () => new NotFound('common.notFound');

/** Items that are not deleted. */
const live = isNull(items.deletedAt);

/** The details row of the input's type, ready to write. */
function prepareDetails(input: UpdateItem): PreparedDetails {
  switch (input.itemType) {
    case 'book':
      return BOOK_DETAILS.prepare(input.book);
    case 'vinyl':
      return VINYL_DETAILS.prepare(input.vinyl);
  }
}

/** The item's details, from its type's table. */
function loadDetails(
  db: Pick<Database, 'select'>,
  item: ItemRow,
): Promise<ItemDetails<ItemType> | undefined> {
  switch (item.itemType) {
    case 'book':
      return BOOK_DETAILS.load(db, item.id);
    case 'vinyl':
      return VINYL_DETAILS.load(db, item.id);
  }
}

/**
 * The name of the creator credited first on the item in the outer query's row, for the
 * temporary list. Built by Drizzle, which qualifies every column of a joined query, so
 * `items.id` names the outer row and not the creator's id.
 */
const firstCreator = (db: Pick<Database, 'select'>) =>
  sql<string | null>`(${db
    .select({ name: creators.name })
    .from(itemCredits)
    .innerJoin(creators, eq(creators.id, itemCredits.creatorId))
    .where(eq(itemCredits.itemId, items.id))
    .orderBy(itemCredits.position)
    .limit(1)})`;

/** The purchase columns of `items` for a price and a date, `null` when empty. */
const purchaseColumns = ({ purchasePrice, purchaseDate }: MarkOwned) => ({
  purchasePriceMinor: purchasePrice?.amountMinor ?? null,
  purchaseCurrency: purchasePrice?.currency ?? null,
  purchaseDate,
});

/**
 * The columns of `items` a create or an edit writes, from the parsed input, its details and its
 * credits.
 */
const itemColumns = (
  input: UpdateItem,
  details: PreparedDetails,
  credits: readonly ResolvedCredit[],
) => ({
  title: input.title,
  ownershipStatus: input.ownershipStatus,
  priority: input.priority,
  rating: input.rating,
  consumed: input.consumed,
  ...purchaseColumns(input),
  notes: input.notes,
  shelfId: input.shelfId,
  searchText: searchText([
    input.title,
    ...details.searchable,
    ...credits.flatMap(({ name, sortName }) => [name, sortName]),
  ]),
});

/** The item's cover and photo, from the pictures read for them. */
const picturesOf = (
  row: Pick<ItemRow, 'coverImageId' | 'photoImageId'>,
  pictures: ReadonlyMap<string, Picture>,
) => ({
  cover: (row.coverImageId && pictures.get(row.coverImageId)) || null,
  photo: (row.photoImageId && pictures.get(row.photoImageId)) || null,
});

/** What everyone with access reads of an item, whatever its type. */
function commonFields(row: ItemRow, collection: Collection, seesPurchaseDetails: boolean) {
  return {
    id: row.id,
    title: row.title,
    ownershipStatus: row.ownershipStatus,
    priority: row.priority,
    rating: row.rating,
    consumed: row.consumed,
    ...(seesPurchaseDetails && {
      purchase: {
        price:
          row.purchasePriceMinor === null || row.purchaseCurrency === null
            ? null
            : { amountMinor: row.purchasePriceMinor, currency: row.purchaseCurrency },
        date: row.purchaseDate,
      },
    }),
    notes: row.notes,
    collection,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * The Catalog module's domain operations on items (ADR-0001), HTTP-agnostic; the REST adapter
 * lives in `@shelvio/api/catalog/feature`. Every operation first asks Collections & Access whether
 * the actor may act in the item's collection, so an item in someone else's or a deleted
 * collection is `NotFound` like an unknown one.
 */
export class Catalog {
  private readonly shelves: Organisation;
  private readonly tags: Organisation;

  constructor(private readonly deps: CatalogDependencies) {
    this.shelves = new Organisation(SHELF, deps);
    this.tags = new Organisation(TAG, deps);
  }

  /**
   * Adds an item to a collection (`item:edit`): the `items` row, its details row, its credits,
   * its genres, its shelf and its tags in one transaction. The ISBN is stored as ISBN-13
   * (`item.invalidIsbn` when it isn't an ISBN). Credits link existing creators or create new
   * ones; see `checkCredits` for what is refused, `checkGenres` for genres and
   * `checkOrganisation` for the shelf and tags. `photoImageId` links a photo the actor uploaded
   * that no other item has (`image.notLinkable` otherwise). `fromCandidate` names the candidate the
   * item was prefilled from: see `fromCandidate` for the IDs it stores, `resolveCredits` for its
   * creators and `copyCover` for its cover.
   */
  async createItem(actor: Actor, collectionId: string, input: CreateItem): Promise<Item> {
    await this.deps.collections.assertCan(actor, collectionId, 'item:edit');
    const details = prepareDetails(input);
    checkCredits(input.itemType, input.credits);
    const { photoImageId } = input;
    if (photoImageId !== null) await this.deps.media.assertOwnPhoto(actor, photoImageId);
    // Both before the transaction: a source's answer never holds the database.
    const candidate = await fromCandidate(this.deps.lookup, input.itemType, input.fromCandidate);
    const coverImageId = await copyCover(this.deps, input.fromCandidate);

    const id = await this.deps.db.transaction(async (tx) => {
      await checkGenres(tx, input.itemType, input.genreIds);
      await checkOrganisation(tx, collectionId, input);
      const credits = await resolveCredits(tx, input.credits, candidate.creatorIds);
      const [item] = await linkingPhoto(photoImageId, () =>
        tx
          .insert(items)
          .values({
            ...itemColumns(input, details, credits),
            collectionId,
            itemType: input.itemType,
            coverImageId,
            photoImageId,
            createdByUserId: actor.userId,
            updatedByUserId: actor.userId,
          })
          .returning({ id: items.id }),
      );
      await details.insert(tx, item.id, candidate.sourceIds);
      await writeCredits(tx, item.id, credits);
      await writeGenres(tx, item.id, input.genreIds);
      await writeTags(tx, item.id, input.tagIds);
      return item.id;
    });
    return this.getItem(actor, id);
  }

  /**
   * One item the actor may see (`collection:view`), with its purchase details only if the actor
   * may see them in its collection.
   */
  async getItem(actor: Actor, id: string): Promise<Item> {
    const item = await this.liveItem(id);
    const { collections } = this.deps;
    const collection = await collections.getCollection(actor, item.collectionId);
    const seesPurchaseDetails = await collections.canSeePurchaseDetails(actor, collection.id);
    const { db, media } = this.deps;
    const [details, credits, genres, shelf, tags, pictures] = await Promise.all([
      loadDetails(db, item),
      loadCredits(db, item.id),
      loadGenres(db, item.id),
      loadShelf(db, item.shelfId),
      loadTags(db, item.id),
      media.pictures([item.coverImageId, item.photoImageId]),
    ]);
    if (!details) throw new Error(`Item ${id} has no details row for its type ${item.itemType}`);
    return {
      ...commonFields(item, collection, seesPurchaseDetails),
      credits,
      genres,
      shelf,
      tags,
      ...picturesOf(item, pictures),
      ...details,
    };
  }

  /**
   * Replaces every editable field of an item (`item:edit`), its details row, its credits, its
   * genres, its shelf and its tags included, in one transaction. The item type and collection stay: `input.itemType` must be the item's own
   * (`common.invalid` for `itemType` otherwise). External IDs, the cover and the photo stay; `updated_at`,
   * `updated_by_user_id` and `search_text` follow the change.
   */
  async updateItem(actor: Actor, id: string, input: UpdateItem): Promise<Item> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    if (input.itemType !== item.itemType) {
      throw new ValidationFailed('common.invalid', { field: 'itemType' });
    }
    const details = prepareDetails(input);
    checkCredits(input.itemType, input.credits);

    await this.deps.db.transaction(async (tx) => {
      await checkGenres(tx, input.itemType, input.genreIds);
      await checkOrganisation(tx, item.collectionId, input);
      const credits = await resolveCredits(tx, input.credits);
      await tx
        .update(items)
        .set({ ...itemColumns(input, details, credits), updatedByUserId: actor.userId })
        .where(eq(items.id, id));
      await details.update(tx, id);
      await writeCredits(tx, id, credits);
      await writeGenres(tx, id, input.genreIds);
      await writeTags(tx, id, input.tagIds);
    });
    return this.getItem(actor, id);
  }

  /**
   * Deletes an item (`item:edit`) by marking it (ADR-0003): from then on it is `NotFound` and
   * left out of every list. Its details row stays with it.
   */
  async deleteItem(actor: Actor, id: string): Promise<void> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    await this.deps.db
      .update(items)
      .set({ deletedAt: this.deps.clock.now(), deletedByUserId: actor.userId })
      .where(eq(items.id, id));
  }

  /**
   * "Mam to" (`item:edit`): a wanted item becomes owned with the given purchase details, an empty
   * one clearing what was kept; the priority stays stored. `item.notWanted` for an owned item,
   * also when someone else marked it owned a moment earlier. Bumps `updated_*`.
   */
  async markOwned(actor: Actor, id: string, input: MarkOwned): Promise<Item> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    // Only a still-wanted row changes, so two people pressing "Mam to" at once can't both win.
    const marked = await this.deps.db
      .update(items)
      .set({ ownershipStatus: 'owned', ...purchaseColumns(input), updatedByUserId: actor.userId })
      .where(and(eq(items.id, id), live, eq(items.ownershipStatus, 'wanted')))
      .returning({ id: items.id });
    if (!marked.length) throw new Conflict('item.notWanted');
    return this.getItem(actor, id);
  }

  /**
   * "Przenieś" (`item:edit` in both collections): the item moves to another collection. Its shelf
   * is cleared and its tags are matched by name in the target, missing ones created there;
   * everything else stays. `item.moveToSameCollection` for its own collection, `NotFound` for one
   * the actor can't see. Bumps `updated_*`.
   */
  async moveItem(actor: Actor, id: string, { collectionId }: MoveItem): Promise<Item> {
    const item = await this.liveItem(id);
    const { collections, db } = this.deps;
    await collections.assertCan(actor, item.collectionId, 'item:edit');
    if (collectionId === item.collectionId) {
      throw new ValidationFailed('item.moveToSameCollection', { field: 'collectionId' });
    }
    await collections.assertCan(actor, collectionId, 'item:edit');

    await db.transaction(async (tx) => {
      const tagIds = await matchTags(tx, id, collectionId);
      // Only a row still live in its collection moves, so a move racing a delete or another
      // move doesn't win silently; the created tags then roll back with it.
      const moved = await tx
        .update(items)
        .set({ collectionId, shelfId: null, updatedByUserId: actor.userId })
        .where(and(eq(items.id, id), live, eq(items.collectionId, item.collectionId)))
        .returning({ id: items.id });
      if (!moved.length) throw notFound();
      await writeTags(tx, id, tagIds);
    });
    return this.getItem(actor, id);
  }

  /**
   * Links a photo the actor uploaded to the item (`item:edit`), in place of the one it had, which
   * is only unlinked (the orphan sweep removes it). `image.notLinkable` for an image that isn't a
   * photo the actor uploaded or that another item has. Bumps `updated_*`.
   */
  async setPhoto(actor: Actor, id: string, { imageId }: SetPhoto): Promise<Item> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    await this.deps.media.assertOwnPhoto(actor, imageId);
    await linkingPhoto(imageId, () => this.writePhoto(actor, id, imageId));
    return this.getItem(actor, id);
  }

  /**
   * Unlinks the item's photo (`item:edit`); the orphan sweep removes its files. Bumps
   * `updated_*`, also when the item had no photo.
   */
  async removePhoto(actor: Actor, id: string): Promise<Item> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    await this.writePhoto(actor, id, null);
    return this.getItem(actor, id);
  }

  /**
   * The temporary collection list (`collection:view`) until `mvp-browse` replaces it: the
   * collection's items with their first creator, newest first, 50 per page; `cursor` is the previous page's `nextCursor`.
   */
  async listCollectionItems(
    actor: Actor,
    collectionId: string,
    { cursor }: { cursor?: string } = {},
  ): Promise<CollectionItemsPage> {
    await this.deps.collections.assertCan(actor, collectionId, 'collection:view');
    if (cursor !== undefined && !isUuid(cursor)) {
      throw new ValidationFailed('common.invalid', { field: 'cursor' });
    }
    // UUIDv7 ids are time-ordered, so the newest item has the greatest id.
    const rows = await this.deps.db
      .select({
        id: items.id,
        itemType: items.itemType,
        title: items.title,
        firstCreator: firstCreator(this.deps.db),
        coverImageId: items.coverImageId,
        photoImageId: items.photoImageId,
      })
      .from(items)
      .where(
        and(
          eq(items.collectionId, collectionId),
          live,
          cursor === undefined ? undefined : lt(items.id, cursor),
        ),
      )
      .orderBy(desc(items.id))
      .limit(COLLECTION_ITEMS_PAGE_SIZE + 1);
    const page = rows.slice(0, COLLECTION_ITEMS_PAGE_SIZE);
    const pictures = await this.deps.media.pictures(
      page.flatMap((row) => [row.coverImageId, row.photoImageId]),
    );
    return {
      items: page.map(({ coverImageId, photoImageId, ...summary }) => ({
        ...summary,
        ...picturesOf({ coverImageId, photoImageId }, pictures),
      })),
      nextCursor: rows.length > COLLECTION_ITEMS_PAGE_SIZE ? page[page.length - 1].id : null,
    };
  }

  /**
   * The items the actor already has or wants that are the same edition: a book by its ISBN-13, a
   * record by its Discogs or MusicBrainz release, whatever the title or the barcode. Looked for
   * where the actor may edit items (`item:edit`), owned items first; `excludeItemId` leaves out
   * the item being edited.
   */
  async findDuplicates(
    actor: Actor,
    ids: EditionIds,
    excludeItemId?: string,
  ): Promise<Duplicate[]> {
    const collections = await this.deps.collections.listCollectionsWhere(actor, 'item:edit');
    return findDuplicates(this.deps.db, collections, ids, excludeItemId);
  }

  /**
   * The creator autocomplete: creators whose name or sort name contains `query`, ignoring case
   * and diacritics, those starting with it first, at most 10. Creators belong to no collection,
   * so anyone signed in may search them.
   */
  searchCreators(query: string): Promise<Creator[]> {
    return searchCreators(this.deps.db, query);
  }

  /**
   * The genre picker's list for `itemType`, in order, without retired genres (items keep those).
   * Genres belong to no collection, so anyone signed in may read them.
   */
  listGenres(itemType: ItemType): Promise<Genre[]> {
    return listGenres(this.deps.db, itemType);
  }

  /** The collection's shelves (`collection:view`) with their live items, by name. */
  listShelves(actor: Actor, collectionId: string): Promise<OrganisationList> {
    return this.shelves.list(actor, collectionId);
  }

  /** Adds a shelf (`organisation:manage`); `shelf.nameTaken` when the name is taken. */
  createShelf(actor: Actor, collectionId: string, input: SaveOrganisationEntry): Promise<Shelf> {
    return this.shelves.create(actor, collectionId, input);
  }

  /** Renames a shelf (`organisation:manage`); `shelf.nameTaken` when the name is taken. */
  renameShelf(actor: Actor, id: string, input: SaveOrganisationEntry): Promise<Shelf> {
    return this.shelves.rename(actor, id, input);
  }

  /** Deletes a shelf (`organisation:manage`); its items stay, without a shelf. */
  deleteShelf(actor: Actor, id: string): Promise<void> {
    return this.shelves.delete(actor, id);
  }

  /** The collection's tags (`collection:view`) with their live items, by name. */
  listTags(actor: Actor, collectionId: string): Promise<OrganisationList> {
    return this.tags.list(actor, collectionId);
  }

  /** Adds a tag (`organisation:manage`); `tag.nameTaken` when the name is taken. */
  createTag(actor: Actor, collectionId: string, input: SaveOrganisationEntry): Promise<Tag> {
    return this.tags.create(actor, collectionId, input);
  }

  /** Renames a tag (`organisation:manage`); `tag.nameTaken` when the name is taken. */
  renameTag(actor: Actor, id: string, input: SaveOrganisationEntry): Promise<Tag> {
    return this.tags.rename(actor, id, input);
  }

  /** Deletes a tag (`organisation:manage`), taking it off its items. */
  deleteTag(actor: Actor, id: string): Promise<void> {
    return this.tags.delete(actor, id);
  }

  /** Points a live item at `imageId` as its photo, or at none; a deleted item is `NotFound`. */
  private async writePhoto(actor: Actor, id: string, imageId: string | null): Promise<void> {
    const written = await this.deps.db
      .update(items)
      .set({ photoImageId: imageId, updatedByUserId: actor.userId })
      .where(and(eq(items.id, id), live))
      .returning({ id: items.id });
    if (!written.length) throw notFound();
  }

  /**
   * The item's row, unless it is deleted. Access to its collection is the caller's to check.
   */
  private async liveItem(id: string): Promise<ItemRow> {
    // An id that isn't a UUID names nothing; Postgres would refuse to compare it.
    if (!isUuid(id)) throw notFound();
    const [item] = await this.deps.db
      .select()
      .from(items)
      .where(and(eq(items.id, id), live));
    if (!item) throw notFound();
    return item;
  }
}
