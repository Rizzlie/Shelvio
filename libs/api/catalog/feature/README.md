# api-catalog-feature

`@shelvio/api/catalog/feature` (`scope:api`, `type:feature`): the Catalog module's Nest module and thin controllers over `@shelvio/api/catalog/domain`.

`CatalogModule.forRootAsync({ imports, useFactory })` takes the database and Collections & Access (`Collections`). The API app wires it in `apps/api/src/app/catalog/catalog.wiring.ts` and passes the Identity and Collections modules in `imports`: the routes sit behind `SessionGuard`, and every operation asks `Collections` about access.

## Routes (under `/api`, all behind `SessionGuard`)

| Route                                 | What it does                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `POST /collections/{id}/items`        | Adds an item from `CreateItem` (a book or a vinyl record). Needs `item:edit`. 201 `Item`.             |
| `GET /collections/{id}/items?cursor=` | The temporary collection list (`CollectionItemsPage`): newest first, 50 per page, until `mvp-browse`. |
| `GET /items/{id}`                     | One item (`Item`), with `purchase` only for someone who may see purchase details.                     |

The contracts are in `@shelvio/shared/contracts`. A body that breaks `CreateItem` (an empty title, a rating of 6, a barcode with letters) is 400 `request.invalid` with issues pointing into the body. An ISBN that is neither a valid ISBN-10 nor ISBN-13 is 400 `item.invalidIsbn`. An unknown, deleted or someone else's collection or item is 404 `common.notFound`.

`CreateItem` is a union (book | vinyl), which a class can't extend, so its DTO is declared over `object` and the controller hands the parsed body on as `CreateItem`.

The HTTP behaviour is tested in the API app (`apps/api/src/app/catalog/items.spec.ts`), on an in-process Nest app with a real Postgres.
