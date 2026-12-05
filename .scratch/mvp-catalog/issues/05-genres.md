# 05: Genres

**What to build:** The Owner classifies an item with any number of genres from its type's fixed list in a searchable multi-select; the item page shows them as chips. See the spec's "Data model" (`genres`, `item_genres`), "Catalog: genres, shelves, tags" and map ticket 06.

**Blocked by:** 03 (Edit and delete an item).

**Status:** done

- [x] `genres` table seeded by a migration with exactly the 20 vinyl and 28 book genres (slugs, Polish names, sort order) from map ticket 06; `retired` flag; `item_genres`.
- [x] `GET /genres?itemType=` returns non-retired genres in sort order; items return their genres (retired ones included) as `{ id, slug, name }`.
- [x] `createItem`/`updateItem` take `genreIds`; a genre of the other type → `item.genreWrongType`; none is allowed.
- [x] Form section Organizacja → Gatunki: searchable multi-select from the type's list; switching type in the add form clears genres of the other type.
- [x] Item page "Organizacja i klasyfikacja" shows genre chips.
- [x] Domain tests: list per type, wrong-type refusal, retired genre hidden from the list but kept on an item.
- [x] E2E: add an item with two genres and see the chips.

Notes: the seed migration gives every genre a fixed UUIDv7, so all databases share the ids; `UNIQUE (item_type, slug)` and `UNIQUE (item_type, sort_order)` guard the lists. That a genre matches the item's type is checked by Catalog, not by a composite foreign key. A retired genre is accepted on save, so an edit keeps what the item has; an unknown id is `common.invalid` (`field: genreIds`). The contract counts a genre given twice once. Items return genres in their list's order. The form holds whole genres (not ids), so a retired genre still shows by name in "Edytuj pozycję"; the picker loads its list only once it is first focused, and switching Typ in the add form clears the genres. The section index gains "Organizacja" between Zakup and Notatki; on the item page the genres sit as chips under "Organizacja i klasyfikacja", in a "Gatunki" row.
