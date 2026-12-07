# 06: The items of a collection as a store

**What to build:** Replace the `collectionItems()` factory (the paginated item list on a collection's page, with a cursor and the pages already loaded) with a component-scoped signal store built on `withHttpResource` (ADR 0006). Behaviour stays the same.

**Blocked by:** 02.

**Status:** done

- [x] A store in `libs/web/catalog/data-access`, no `providedIn`, provided by `CollectionPage`; the collection id enters through a `signalMethod`. It keeps today's interface for the page: the items so far, whether there are more, and loading the next page.
- [x] `collectionItems` is removed from the library's exports; `collection-items.spec.ts` becomes the store's spec with the same cases.
- [x] `collections.spec.ts` passes unchanged.
- [x] `nx run-many -t lint test build` passes.

## Notes

- mvp-browse will rework this list (filters, sorting, search). If its tickets start first, build their list on a store like this one instead and drop this ticket.
- `CollectionItemsStore` exposes `loading()` too: the page's "Ta kolekcja jest pusta" waits for no page to be on its way, as it did with the factory. `CollectionPage` connects `forCollection` in its constructor; the store's state (`collectionId`, `cursor`, `earlier`) and the `page*` members of `withHttpResource` are public, as in the other stores.
