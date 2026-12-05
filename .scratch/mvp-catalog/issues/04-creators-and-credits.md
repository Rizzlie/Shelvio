# 04: Creators and credits

**What to build:** In the item form the Owner adds creators with a diacritic-insensitive autocomplete over existing creators, or creates a new one with "Utwórz „…”" and a suggested "Nazwa do sortowania", picks a role per credit and orders credits by dragging; the item page lists "Name · rola". See the spec's "Catalog: creators", "Data model" (`creators`, `item_credits`) and UI brief 3.5 section 2.

**Blocked by:** 03 (Edit and delete an item).

**Status:** done

- [x] `creators` table (name, nullable sort name, search column over `lower(unaccent())` of name and sort name with a trigram index, three source-ID columns each partial-unique) and `item_credits` (PK `(item_id, creator_id)`, `UNIQUE (item_id, role, position)`, cascading with the item).
- [x] `createItem`/`updateItem` accept credits as `{ creatorId }` or `{ newCreator: { name, sortName? } }` with a role, in order; names normalised (NFC, trimmed, whitespace collapsed); "Utwórz" always creates a new creator; roles per type (book: author, translator; vinyl: artist) → `item.roleNotAllowed`; the same creator twice → `item.creatorCreditedTwice`.
- [x] `search_text` includes credited creators' names and sort names.
- [x] `GET /creators?query=` returns at most 10, case- and diacritic-insensitive substring over name and sort name, prefix matches first.
- [x] Form section Twórcy: rows with autocomplete, role select, drag handle, remove, "+ Dodaj twórcę"; last option "Utwórz „…”" with an inline editable "Nazwa do sortowania" suggested by a pure utility (book author "Nazwisko, Imię"; artist without a leading "The"); existing creators show no editable fields. Switching type in the add form resets roles invalid for the new type.
- [x] Item page section Twórcy ("Name · rola"); the temporary list shows the first creator.
- [x] Unit tests for the sort-name suggestion. Domain tests: credits create/replace, roles per type, duplicate creator refused, autocomplete by sort name ("tokarczuk, olga" finds "Olga Tokarczuk"), diacritics ignored, explicit "Utwórz" always new.
- [x] E2E: add a book with an author and a translator (one new, one existing) and reorder them.

Notes: `creators.search_text` is folded in TypeScript (the same `fold` as `items.search_text`, matching Postgres' `unaccent`) rather than a generated `lower(unaccent(...))` column, which would need an immutable wrapper function; the migration enables `pg_trgm` for its trigram index. `position` counts across the item's credits (0, 1, 2…), so dragging a translator above an author is kept; `UNIQUE (item_id, role, position)` holds trivially. The "Nazwisko, Imię" suggestion applies to translators as well as authors. A role switch in the add form maps a role the new type doesn't credit to its first role.
