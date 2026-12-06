# 02: `withHttpResource`, the store feature every server-data store is built on

**What to build:** A signal store feature over Angular's `httpResource`, in a new library, so that every store holding server data has the same inside (ADR 0006). Today `CollectionsStore` and `organisationEntries()` each wrap an `httpResource` by hand, with a copied `change()` helper. This ticket builds the feature only; tickets 03–07 move the stores onto it.

**Blocked by:** none.

**Status:** done

- [x] New library `libs/web/shared/server-data` (`web-shared-server-data`, tags `scope:web`, `type:util`, import `@shelvio/web/shared/server-data`), generated with the Nx generator like the other `libs/web/shared/*` libraries.
- [x] `withHttpResource(name, request, options)`: `request` reads the store (`(store) => url | request | undefined`, where `undefined` asks nothing); `options.parse` is the Zod parse. Under `name` it gives the store the value, the status, whether it is loading, the error, and a setter to write an API answer back without asking again (e.g. `item()`, `itemStatus()`, `itemLoading()`, `itemError()`, `setItem()`), keeping the resource itself private. Exact member names are the implementer's call, kept consistent.
- [x] Option `defaultValue`: the value while nothing has answered and when the request fails, so a failure reads as an empty answer (suggestions).
- [x] Option `onNotFound: 'show404'`: when the request answers 404, show "Nie znaleziono" at the address the person opened, as `notFoundOnPageLoad` does today (`router.navigateByUrl('/404', { browserUrl })`). Without the option a 404 is just an error.
- [x] A spec on a small test store with `HttpTestingController`: value and parse, status/loading/error, the setter, `defaultValue` on failure, `onNotFound` redirecting with the address kept, and no redirect without it.
- [x] `nx run-many -t lint test build` passes.

## Notes

- `@ngrx/signals` 22 has no store feature for resources; `@ngrx/signals/resource` only extends a resource and is experimental, so it is not used here.
- Keep the interface small: tickets 03–07 are its callers; add an option only when one of them needs it.
- Besides the setter the feature gives `reload${Name}()` (e.g. `reloadItem()`): 03 and 04 ask for the list again after a change, and the resource stays private.
