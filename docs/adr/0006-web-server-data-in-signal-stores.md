# The web app keeps server data in signal stores

Every piece of server data the web app reads or changes lives in an NgRx signal store in a `libs/web/*/data-access` library. One standard replaces the five shapes that grew up before (a root store over `httpResource`, a store with `withState`, bare `httpResource` factory functions, route resolvers and a write-only client), so a new ticket no longer picks its own.

- **Scope follows who reads the data at the same time.** A store is `providedIn: 'root'` when many places on screen read one copy (the collection list, the current user); it goes in a route's `providers` when several pages under one path share it (an item's page and its edit page); it goes in a component's `providers` when one view reads it (a collection's shelves and tags, the items of a collection, genre and creator suggestions, one instance per credit row).
- **The interface is signals for reads and async methods for writes.** A write lives in the store that holds what it changes, so it can update it. An expected refusal comes back as a typed result (`{ refused: 'nameTaken' }`), not a thrown problem; anything else is thrown and reaches the global error handler. A store exposes only what views use. A parameter such as `collectionId` enters the store's state through a `signalMethod` the view connects its signal to.
- **Inside, a store uses `withHttpResource`** from `@shelvio/web/shared/server-data`: a store feature over Angular's `httpResource` that parses with Zod and gives the value, status, loading, error and a setter for writing an API answer back, with `defaultValue` (an empty answer instead of an error, for suggestions) as an option. `CurrentUserStore` is the one exception: the `signedIn` guard needs a promise and the 401 interceptor needs `forget()`, so it keeps `withState`.
- **No route resolvers.** A page renders at once with a shared loading indicator while its store loads, and a 404 sends it to "Nie znaleziono" afterwards. Both live in the route's frame (`ItemFrame`, `CollectionFrame`), the component around the route's pages, not in the store: a store in a route's `providers` outlives its page, so only a view on screen may navigate. A collection's page reads the collection from `CollectionsStore` by id; `create` and `rename` write the API's answer into the list before reloading it, so navigating to a new collection finds it.
- **No cache shared between views.** A component-scoped store asks again each time its view opens, so item counts and other people's changes show up without any invalidation. This is enough because two views of the same list are never on screen together.

## Considered options

- **Factory functions over `httpResource` next to stores** (`organisationEntries()`, `collectionItems()`): rejected; two standards for the same need, chosen ticket by ticket.
- **Route resolvers for a page's entity**: rejected; the router cannot wait on a signal, so a store-backed resolver needs a bridge back to a promise, and the resolver and the store become two sources of the same entity (the old `latest()` overlay).
- **One root store per kind with a per-collection cache**: rejected; it only pays off when two views of one list are on screen at once, which the UI never does, and it brings invalidation on every item save.

## Amendments

- 2026-12-07: `withHttpResource` lost its `onNotFound: 'show404'` option. Angular keeps a route's `providers` injector after the route is left, so `ItemStore`'s redirect fired for an answer that arrived after the person had gone elsewhere and showed "Nie znaleziono" on that page. The 404 now goes through the route's frame, as `CollectionFrame` already did.
