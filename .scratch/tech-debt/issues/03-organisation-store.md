# 03: `OrganisationStore`, a collection's shelves and tags in one store per view

**What to build:** Replace the `organisationEntries()` factory with `OrganisationStore`, a component-scoped signal store holding both a collection's shelves and its tags (ADR 0006). It is provided once per view that shows them: "Półki i tagi" (`OrganisationSettings`) and the item form's Organizacja section, where `ShelfField` and `TagsField` inject it from their parent instead of each creating a list. A taken name comes back as a typed result, so the two forms stop reading problem codes.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] `OrganisationStore` in `libs/web/catalog/data-access` (it stays in catalog, like the API's organisation in `libs/api/catalog/domain`), no `providedIn`, built on `withHttpResource`. The collection enters through a `signalMethod` (`forCollection(signal)`); nothing is asked while it holds `undefined`.
- [ ] Shelves and tags as two lists in the one store. The tags list is asked for only once something wants it, so `TagsField` still loads tags on first focus. Each view still asks afresh when it opens: no cache shared between views.
- [ ] `create` / `rename` per kind answer the API's `{ id, name }`, or `{ refused: 'nameTaken' }` for `shelf.nameTaken` / `tag.nameTaken`; any other failure is thrown. `remove` as today. After a change the list is asked for again (order and counts are the API's).
- [ ] `OrganisationSettings` provides the store and hands each kind to its `OrganisationSection`. The Organizacja section of the item form provides it for `ShelfField`, `TagsField` and `NewShelfDialog`. The `problemOf(e)?.code === '…nameTaken'` try/catch in `new-shelf-dialog.ts` and `organisation-name-form.ts` is gone, replaced by the typed result.
- [ ] How a failed load shows stays as it is (decided in the review; no new error UI here).
- [ ] `organisationEntries` and its types are removed from the library's exports. `organisation-entries.spec.ts` becomes the store's spec (`HttpTestingController`), with a case for the typed `nameTaken` result. `catalog.spec.ts` and `collections.spec.ts` pass unchanged.
- [ ] `nx run-many -t lint test build` passes.
