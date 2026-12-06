# 04: Collection pages read `CollectionsStore`, no `collectionResolver`

**What to build:** Move `CollectionsStore` onto `withHttpResource` and make it the one source of a collection (ADR 0006). The collection's page and its settings read the collection from the store by id instead of from `collectionResolver`, so `latest()` (the overlay that patched a rename into the resolved collection) goes away. The page renders at once with a loading indicator, and shows "Nie znaleziono" when the loaded list has no such collection.

**Blocked by:** 02.

**Status:** done

- [x] `CollectionsStore` (root) built on `withHttpResource`; its own `change()` helper is gone. `create` and `rename` write the API's answer into the list before asking for it again, so navigating to a just-created collection finds it.
- [x] A way to read one collection by id from the store that tells "not loaded yet", "found" and "not on the loaded list" apart. The collection page and the settings tabs below it show a shared loading indicator (a plain `mat-progress-bar`; designed skeletons are out of scope) until the list has loaded, then the collection, or "Nie znaleziono" at the address the person opened when it is not on the list.
- [x] `collectionResolver` is removed from `collections.routes.ts` and from the library; pages no longer take a `collection` input from the route.
- [ ] Whichever of 04 and 05 lands second removes `notFoundOnPageLoad` (`apps/web/src/app/not-found-on-page-load.ts`) and its registration in `app.config.ts`, once no resolver is left.
- [x] Specs: `collections-store.spec.ts` through the store's interface (including the answer written into the list on create/rename); `collections.spec.ts` updated only where behaviour changed (loading indicator, 404 after render).
- [x] `nx run-many -t lint test build` and the e2e suite pass.

## Notes

- An open item page keeps showing its collection's old name after a rename until the item is opened again. This was accepted in the review, since a rename happens on another page.
- 04 landed first, so `notFoundOnPageLoad` stays for `itemResolver`; 05 removes it.
- `byId(id)` answers a `CollectionById` (`loading` / `found` / `missing`). `CollectionFrame`, the `collections/:collectionId` route's component, shows the progress bar, sends a missing collection to "Nie znaleziono", and renders its outlet only once the collection is found. The pages below take `collectionId` from the route and read the collection from the store with `collection(id)`.
- The redirect waits while a navigation is on its way, so deleting a collection lands on `/` and not on "Nie znaleziono" when the reloaded list arrives first.
