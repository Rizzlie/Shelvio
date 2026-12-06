# 06: Shelves and tags

**What to build:** The Owner manages a collection's shelves and tags in "Ustawienia kolekcji" → "Półki i tagi", puts an item on a shelf and gives it tags in the item form (creating new ones on the spot), and sees both on the item page. See the spec's "Data model" (`shelves`, `tags`, `item_tags`), "Catalog: genres, shelves, tags" and UI brief 3.5 (section 6) and 3.6.

**Blocked by:** 03 (Edit and delete an item).

**Status:** done

- [x] `shelves` and `tags` tables (trimmed names 1–50 chars, unique per collection on `lower(name)`, FK to `collections` cascading on delete); `items.shelf_id` with `ON DELETE SET NULL`; `item_tags` cascading from both sides.
- [x] Operations and REST: list with item counts (non-deleted items only), create, rename, delete for shelves and tags, all requiring `organisation:manage`; `shelf.nameTaken` / `tag.nameTaken`; deleting does not bump items' `updated_*`.
- [x] `createItem`/`updateItem` take `shelfId` and `tagIds`, which must belong to the item's collection (`organisation.otherCollection`).
- [x] "Półki i tagi" tab: two lists with name, item count, inline "Zmień nazwę", "Usuń" with "Pozycje z tej półki zostaną bez półki." / "Tag zostanie usunięty z N pozycji." (ICU plural), "+ Nowa półka", "+ Nowy tag".
- [x] Form section Organizacja: Półka select with "Bez półki" and "+ Nowa półka"; Tagi chips with autocomplete and "Utwórz tag „…”"; the shelf preselected from the add page's shelf context.
- [x] Item page shows "Półka: <name>" and tag chips.
- [x] The e2e seed gives "Dom" shelves "Salon" and "Sypialnia", tags "prezent", "ulubione", "do-sprzedania", and a few items without images (an owned book, a wanted book with priority, a vinyl record).
- [x] Domain tests: unique names ignoring case, counts, shelf delete clears `shelf_id`, tag delete removes links, organisation from another collection refused.
- [x] E2E: create a shelf and a tag in settings, use them on an item, delete the shelf and see the item without a shelf.

Notes: shelves and tags share one implementation in Catalog (`Organisation`, given the `SHELF` or `TAG` kind) and one in the web app (`organisationEntries(kind, collectionId)`). Uniqueness is the unique index on `(collection_id, lower(name))`; Catalog turns its violation into `Conflict` (409) `shelf.nameTaken` / `tag.nameTaken`. Listing needs only `collection:view`, because the item form lists them too (Contributors in `mvp-sharing`); creating, renaming and deleting need `organisation:manage`. An unknown shelf or tag id on an item is `common.invalid` (`field: shelfId | tagIds`), another collection's `organisation.otherCollection`. Items return `shelf` (`{ id, name }` or `null`) and `tags` in Polish alphabetical order. "Półki i tagi" is the `settings/organisation` tab. In the item form Półka is a select ("Bez półki", the shelves, "+ Nowa półka", which opens a "Nowa półka" dialog), Tagi is a chip autocomplete loaded on first focus with "Utwórz tag „…”" unless the name exists in any case; "Dodaj pozycję" takes a `shelf` query parameter, and changing "Do kolekcji" clears the shelf and the tags. The e2e seed writes "Dom" through the Catalog operations.
