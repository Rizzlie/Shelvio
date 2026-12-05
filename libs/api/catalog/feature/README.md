# api-catalog-feature

`@shelvio/api/catalog/feature` (`scope:api`, `type:feature`): the Catalog module's Nest module and thin controllers over `@shelvio/api/catalog/domain`.

`CatalogModule.forRootAsync({ imports, useFactory })` takes the database, the clock and Collections & Access (`Collections`). The API app wires it in `apps/api/src/app/catalog/catalog.wiring.ts` and passes the Identity and Collections modules in `imports`: the routes sit behind `SessionGuard`, and every operation asks `Collections` about access.

## Routes (under `/api`, all behind `SessionGuard`)

| Route                                 | What it does                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `POST /collections/{id}/items`        | Adds an item from `CreateItem` (a book or a vinyl record). Needs `item:edit`. 201 `Item`.               |
| `GET /collections/{id}/items?cursor=` | The temporary collection list (`CollectionItemsPage`): newest first, 50 per page, until `mvp-browse`.   |
| `GET /items/{id}`                     | One item (`Item`), with `purchase` only for someone who may see purchase details.                       |
| `PUT /items/{id}`                     | Replaces every editable field from `UpdateItem`. Needs `item:edit`. 200 `Item`.                         |
| `DELETE /items/{id}`                  | Soft-deletes the item. Needs `item:edit`. 204; from then on the item is 404.                            |
| `GET /creators?query=`                | The creator autocomplete (`Creator[]`): at most 10, by name or sort name, those starting with it first. |
| `GET /genres?itemType=`               | The genre picker's list (`Genre[]`) for `book` or `vinyl`: in order, without retired genres.            |

The contracts are in `@shelvio/shared/contracts`. A body that breaks `CreateItem` or `UpdateItem` (an empty title, a rating of 6, a barcode with letters) is 400 `request.invalid` with issues pointing into the body. An ISBN that is neither a valid ISBN-10 nor ISBN-13 is 400 `item.invalidIsbn`. A credit with a role the item type doesn't credit is 400 `item.roleNotAllowed`, the same creator twice 400 `item.creatorCreditedTwice`, and an unknown `creatorId` 400 `common.invalid` (`field: credits`). A genre from another item type's list is 400 `item.genreWrongType`, an unknown one 400 `common.invalid` (`field: genreIds`). An empty `query` for `/creators` and a missing or unknown `itemType` for `/genres` are 400 `request.invalid`. An `UpdateItem` with another `itemType` than the item's is 400 `common.invalid` (`field: itemType`). An unknown, deleted or someone else's collection or item is 404 `common.notFound`.

`CreateItem` and `UpdateItem` are unions (book | vinyl), which a class can't extend, so their DTOs are declared over `object` and the controller hands the parsed body on with its contract's type.

The HTTP behaviour is tested in the API app (`apps/api/src/app/catalog/items.spec.ts`, `creators.spec.ts`, `genres.spec.ts`), on an in-process Nest app with a real Postgres.
