# web-shared-server-data

`@shelvio/web/shared/server-data` (`scope:web`, `type:util`): `withHttpResource`, the signal store feature every store holding server data is built on (ADR 0006), and `show404`.

## `withHttpResource(name, request, options)`

Wraps Angular's `httpResource` in an NgRx signal store. `request` reads the store, so the request follows its state, and asks nothing while it returns `undefined`. Under `name` (here `'item'`) the store gets:

- `item()`: the answer, parsed with `options.parse` (a Zod schema's `parse`); `undefined` until there is one and on error.
- `itemStatus()`, `itemLoading()`, `itemError()`: the resource's status, whether a request is on its way, and why the last one failed (an `HttpErrorResponse` or a parse error).
- `setItem(answer)`: writes an API answer (to a save) in without asking again.
- `reloadItem()`: asks again after a change, keeping the value until the answer.

The resource itself stays private. Writes are the store's own methods, using `setItem` or `reloadItem` once the API answers.

```ts
export const ItemStore = signalStore(
  withState({ itemId: undefined as string | undefined }),
  withHttpResource(
    'item',
    ({ itemId }) => {
      const id = itemId();
      return id ? itemUrl(id) : undefined;
    },
    { parse: Item.parse, onNotFound: 'show404' },
  ),
  withMethods((store) => ({
    forItem: signalMethod((itemId: string) => patchState(store, { itemId })),
  })),
);
```

### Options

- `defaultValue`: the value while nothing has answered and when the request fails, so a failure reads as an empty answer (suggestions). With it, `item()` is never `undefined`.
- `onNotFound: 'show404'`: a 404 answer shows "Nie znaleziono" at the address the person opened (`/404` with `browserUrl` kept). Without it a 404 is just an error. Only for a store that belongs to the page on screen, since it navigates whenever its request answers 404.

`@ngrx/signals/resource` is not used: it only extends a resource and is experimental.

## `show404(router)`

Shows "Nie znaleziono" at the address the person opened, as `onNotFound: 'show404'` does. It is for a page that finds out its data is missing in some way other than a 404 answer, such as `CollectionFrame` when a collection is not on the person's list.
