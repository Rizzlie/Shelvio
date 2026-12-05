# web-collections-data-access

`@shelvio/web/collections/data-access` (`scope:web`, `type:data-access`): the signed-in person's collections, over `/api/collections`.

- `CollectionsStore` (root): `collections()` lists the person's collections in the API's order (Polish alphabetical). The list stays empty until the API answers. `create(name)`, `rename(id, name)` and `remove(id)` send the change and then load the list again, so names and order always come from the API. `latest(collection)` gives the collection as the list has it now. Use it inside a `computed`, so a page that got its collection from the resolver also shows a rename. `loaded()` says whether the list has arrived. `addTargets()` gives the collections new items may go to (those where the person's role may add items).
- `canEditItems(role)`: whether a role may add, edit and delete items (`item:edit` on the API). `addTargets()` and the item page's Edytuj and Usuń use it.
- `collectionResolver`: the route's `collectionId` as a `Collection`. An unknown, deleted or someone else's collection fails the navigation with a 404, and the app's navigation error handler shows "Nie znaleziono" at the address the person opened.
- `collectionLink(id)` and `collectionSettingsLink(id)`: router commands for `/collections/<id>` and its settings. Invitation links (`mvp-sharing`) use the collection route, so it stays stable.
