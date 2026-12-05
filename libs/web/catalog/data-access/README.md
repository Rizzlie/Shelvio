# web-catalog-data-access

`@shelvio/web/catalog/data-access` (`scope:web`, `type:data-access`): items over `/api/items` and `/api/collections/{id}/items`, and creators over `/api/creators`.

- `ItemsClient` (root): `create(collectionId, body)` adds an item and `update(id, body)` replaces every editable field of one; both answer with the `Item` the API stored. `remove(id)` deletes an item.
- `itemResolver`: the route's `itemId` as an `Item`. An unknown, deleted or someone else's item fails the navigation with a 404, and the app shows "Nie znaleziono".
- `collectionItems(collectionId)`: the temporary collection list until `mvp-browse` replaces it, for the collection id in the `collectionId` signal. It loads 50 items at a time, newest first. `loadMore()` appends the next page, and when the signal changes the list starts over. `loaded()` says whether the first page has arrived, so an empty list really means an empty collection. Call it in an injection context.
- `creatorSuggestions(query)`: the existing creators the creator autocomplete offers for what is typed (the `query` signal) (at most 10, by name or sort name, ignoring case and diacritics, those starting with it first). Empty while nothing is typed, while the answer is on its way and when the search fails, so "Utwórz „…”" always stays. Typing again cancels the search before. Call it in an injection context.
- `ADD_ITEM_PATH` and `AddItemContext`: where "Dodaj pozycję" lives, and the query parameters that carry where "Dodaj" was pressed (`collection`, `itemType`, `ownershipStatus`). `injectAddItemContext()` reads the collection from the page on screen (a collection page or an item page) after each navigation. `itemLink(id)` gives the router commands for an item's page, and `editItemLink(id)` for its "Edytuj pozycję".
