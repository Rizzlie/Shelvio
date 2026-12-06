# web-collections-data-access

`@shelvio/web/collections/data-access` (`scope:web`, `type:data-access`): the signed-in person's collections, over `/api/collections`.

- `CollectionsStore` (root, on `withHttpResource`): the one source of a collection (ADR 0006). `collections()` lists the person's collections in the API's order (Polish alphabetical). The list stays empty until the API answers. `byId(id)` reads one collection from the list as a `CollectionById`: `loading` until the list has arrived, then `found` with the collection or `missing`. A failed reload keeps the last list. Use it inside a `computed` to follow renames. `create(name)` and `rename(id, name)` write the API's answer into the list, so a new collection is found at once, and `remove(id)` deletes. Each change then loads the list again, so names and order always come from the API. `loaded()` says whether the list has arrived. `addTargets()` gives the collections new items may go to (those where the person's role may add items).
- `canEditItems(role)`: whether a role may add, edit and delete items (`item:edit` on the API). `addTargets()` and the item page's Edytuj and Usuń use it.
- `collectionLink(id)` and `collectionSettingsLink(id)`: router commands for `/collections/<id>` and its settings. Invitation links (`mvp-sharing`) use the collection route, so it stays stable.
