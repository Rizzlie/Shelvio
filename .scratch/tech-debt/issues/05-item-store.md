# 05: `ItemStore` for an item's pages and "Dodaj pozycję", no `itemResolver` or `ItemsClient`

**What to build:** One route-scoped `ItemStore` holds an item and every change to it (ADR 0006). Today an item is read by `itemResolver` and written by `ItemsClient`, which updates nothing. The store is provided on the `items/:itemId` parent route, shared by the item's page and "Edytuj pozycję", and on the `add` route for "Dodaj pozycję".

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] `ItemStore` in `libs/web/catalog/data-access`, no `providedIn`, built on `withHttpResource` with `onNotFound: 'show404'`. The item id enters through a `signalMethod`; on the `add` route it stays empty and nothing is asked.
- [ ] `update` writes the API's answer into the store, so the item's page shows the edit after "Zapisz" without asking again. `remove` as today. `create(collectionId, body)` answers the saved item and does not write it into the store ("Dodaj pozycję" starts the form over, as today).
- [ ] `catalog.routes.ts`: `ItemStore` in the `providers` of the `items/:itemId` parent and of the `add` route; `resolve: { item: itemResolver }` is gone from both child routes.
- [ ] The item's page and "Edytuj pozycję" read the item from the store and show a shared loading indicator (plain `mat-progress-bar`) until it has loaded. `EditItemPage` splits into the page (indicator, store, save and cancel navigation) and an inner form component taking the loaded item as `input.required<Item>()`, so the form model (`linkedSignal(() => itemFormOf(item()))`) is unchanged.
- [ ] `ItemsClient` and `itemResolver` are deleted and removed from the library's exports.
- [ ] Whichever of 04 and 05 lands second removes `notFoundOnPageLoad` and its registration in `app.config.ts`.
- [ ] Specs: a store spec with `HttpTestingController` (load, 404 redirect, update written back, create, remove); `catalog.spec.ts` updated only where behaviour changed (loading indicator, 404 after render).
- [ ] `nx run-many -t lint test build` and the e2e suite pass.

## Notes

- A route's `providers` injector outlives the page: Angular keeps it with the route, so `ItemStore` and its last answer survive leaving the item. Opening the same item again then asks nothing, and after a 404 the redirect (`onNotFound: 'show404'` reacts to the error changing) does not happen a second time; the page shows the error instead. Make reopening an item ask again (e.g. `forItem` reloads), and cover "open a missing item, go back, open it again" in the store spec.
