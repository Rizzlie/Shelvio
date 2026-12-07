# 05: `ItemStore` for an item's pages and "Dodaj pozycję", no `itemResolver` or `ItemsClient`

**What to build:** One route-scoped `ItemStore` holds an item and every change to it (ADR 0006). Today an item is read by `itemResolver` and written by `ItemsClient`, which updates nothing. The store is provided on the `items/:itemId` parent route, shared by the item's page and "Edytuj pozycję", and on the `add` route for "Dodaj pozycję".

**Blocked by:** 02.

**Status:** done

- [x] `ItemStore` in `libs/web/catalog/data-access`, no `providedIn`, built on `withHttpResource` with `onNotFound: 'show404'`. The item id enters through a `signalMethod`; on the `add` route it stays empty and nothing is asked.
- [x] `update` writes the API's answer into the store, so the item's page shows the edit after "Zapisz" without asking again. `remove` as today. `create(collectionId, body)` answers the saved item and does not write it into the store ("Dodaj pozycję" starts the form over, as today).
- [x] `catalog.routes.ts`: `ItemStore` in the `providers` of the `items/:itemId` parent and of the `add` route; `resolve: { item: itemResolver }` is gone from both child routes.
- [x] The item's page and "Edytuj pozycję" read the item from the store and show a shared loading indicator (plain `mat-progress-bar`) until it has loaded. `EditItemPage` splits into the page (indicator, store, save and cancel navigation) and an inner form component taking the loaded item as `input.required<Item>()`, so the form model (`linkedSignal(() => itemFormOf(item()))`) is unchanged.
- [x] `ItemsClient` and `itemResolver` are deleted and removed from the library's exports.
- [x] Whichever of 04 and 05 lands second removes `notFoundOnPageLoad` and its registration in `app.config.ts`.
- [x] Specs: a store spec with `HttpTestingController` (load, 404 redirect, update written back, create, remove); `catalog.spec.ts` updated only where behaviour changed (loading indicator, 404 after render).
- [x] `nx run-many -t lint test build` and the e2e suite pass.

## Notes

- A route's `providers` injector outlives the page: Angular keeps it with the route, so `ItemStore` and its last answer survive leaving the item. Opening the same item again then asks nothing, and after a 404 the redirect (`onNotFound: 'show404'` reacts to the error changing) does not happen a second time; the page shows the error instead. Make reopening an item ask again (e.g. `forItem` reloads), and cover "open a missing item, go back, open it again" in the store spec.
- `ItemFrame`, the parent route's component, calls `forItem` once per opening and shows the shared `mat-progress-bar` until the store holds the item at the address, so the indicator lives there rather than in each page (as `CollectionFrame` in 04). Moving from the item's page to "Edytuj pozycję" and back keeps the frame, so it asks nothing; leaving the item and opening it again builds a new frame, which asks again. Pages read the item with `injectOpenedItem()`. A reopened item shows the indicator until the fresh answer is in, so neither its page nor "Edytuj pozycję" builds on the last one. A failure other than 404 leaves the frame empty and goes to the app's error handler (the snackbar), as the resolver's failed navigation did. `confirmDiscard` lets a route go whose page never showed.
- `update(body)` and `remove()` act on the held item, so they take no id.
- `notFoundOnPageLoad` was registered in `app-router.ts`, not `app.config.ts`.
- "Dodaj" lost its context on a collection's pages with 04 (it read the resolved `collection`). `AddItemButton` now reads the route's `:collectionId` itself. On an item's pages, which have no `:collectionId`, "Dodaj" no longer starts from the item's collection: "Dodaj pozycję" picks one, as it does anywhere else outside a collection.

## Comments

- 2026-12-07: the 404 redirect moved from `ItemStore` (`onNotFound`, since removed from `withHttpResource`) to `ItemFrame`. The route keeps the store after the item is left, so a 404 answering late showed "Nie znaleziono" on the page the person had gone to. See the amendment to ADR 0006.
