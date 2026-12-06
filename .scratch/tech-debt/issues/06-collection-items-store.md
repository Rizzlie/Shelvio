# 06: The items of a collection as a store

**What to build:** Replace the `collectionItems()` factory (the paginated item list on a collection's page, with a cursor and the pages already loaded) with a component-scoped signal store built on `withHttpResource` (ADR 0006). Behaviour stays the same.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] A store in `libs/web/catalog/data-access`, no `providedIn`, provided by `CollectionPage`; the collection id enters through a `signalMethod`. It keeps today's interface for the page: the items so far, whether there are more, and loading the next page.
- [ ] `collectionItems` is removed from the library's exports; `collection-items.spec.ts` becomes the store's spec with the same cases.
- [ ] `collections.spec.ts` passes unchanged.
- [ ] `nx run-many -t lint test build` passes.

## Notes

- mvp-browse will rework this list (filters, sorting, search). If its tickets start first, build their list on a store like this one instead and drop this ticket.
