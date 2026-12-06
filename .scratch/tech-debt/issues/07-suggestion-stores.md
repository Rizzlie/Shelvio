# 07: Genre and creator suggestions as stores

**What to build:** Replace the `genreList()` and `creatorSuggestions()` factories with component-scoped signal stores built on `withHttpResource` with `defaultValue: []`, so a failed request still offers nothing instead of an error (ADR 0006). Behaviour stays the same.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] `GenreListStore`, provided by `GenresField`; the item type enters through a `signalMethod`.
- [ ] `CreatorSuggestionsStore`, provided by each `CreditRow`, so every credit row searches on its own, as today; what is typed enters through a `signalMethod`. Typing again still cancels the search before, and nothing is offered while a search is on its way.
- [ ] `genreList` and `creatorSuggestions` are removed from the library's exports; their specs become the stores' specs with the same cases.
- [ ] `catalog.spec.ts` passes unchanged.
- [ ] `nx run-many -t lint test build` passes.
