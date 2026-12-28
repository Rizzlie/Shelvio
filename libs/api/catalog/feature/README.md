# api-catalog-feature

`@shelvio/api/catalog/feature` (`scope:api`, `type:feature`): the Catalog module's Nest module and thin controllers over `@shelvio/api/catalog/domain`.

`CatalogModule.forRootAsync({ imports, useFactory })` takes the database, the clock, Collections & Access (`Collections`) and `Media`. The API app wires it in `apps/api/src/app/catalog/catalog.wiring.ts` and passes the Identity, Collections and Media modules in `imports`: the routes sit behind `SessionGuard`, and every operation asks `Collections` about access.

## Routes (under `/api`, all behind `SessionGuard`)

| Route                                 | What it does                                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /collections/{id}/items`        | Adds an item from `CreateItem` (a book or a vinyl record). Needs `item:edit`. 201 `Item`.                                                              |
| `GET /collections/{id}/items?cursor=` | The temporary collection list (`CollectionItemsPage`): newest first, 50 per page, until `mvp-browse`.                                                  |
| `GET /items/{id}`                     | One item (`Item`), with `purchase` only for someone who may see purchase details.                                                                      |
| `PUT /items/{id}`                     | Replaces every editable field from `UpdateItem`. Needs `item:edit`. 200 `Item`.                                                                        |
| `POST /items/{id}/mark-owned`         | "Mam to" from `MarkOwned`: a wanted item becomes owned. Needs `item:edit`. 200 `Item`; 409 `item.notWanted`.                                           |
| `POST /items/{id}/move`               | "Przenieś" from `MoveItem`: the item moves to another collection. Needs `item:edit` in both. 200 `Item`.                                               |
| `PUT /items/{id}/photo`               | The item's photo becomes `SetPhoto.imageId`, uploaded by the actor. Needs `item:edit`. 200 `Item`.                                                     |
| `DELETE /items/{id}/photo`            | The item no longer has a photo. Needs `item:edit`. 200 `Item`.                                                                                         |
| `DELETE /items/{id}`                  | Soft-deletes the item. Needs `item:edit`. 204; from then on the item is 404.                                                                           |
| `GET /creators?query=`                | The creator autocomplete (`Creator[]`): at most 10, by name or sort name, those starting with it first.                                                |
| `GET /duplicates?isbn13=`             | The person's items of the same edition (`Duplicate[]`), owned first; or by `discogsReleaseId`, `musicbrainzReleaseId`; `excludeItemId` leaves one out. |
| `GET /genres?itemType=`               | The genre picker's list (`Genre[]`) for `book` or `vinyl`: in order, without retired genres.                                                           |
| `GET /collections/{id}/shelves`       | The collection's shelves (`OrganisationList`): by name, each with its live items' count.                                                               |
| `POST /collections/{id}/shelves`      | Adds a shelf from `SaveOrganisationEntry`. Needs `organisation:manage`. 201 `Shelf`.                                                                   |
| `PATCH /shelves/{id}`                 | Renames a shelf. Needs `organisation:manage`. 200 `Shelf`.                                                                                             |
| `DELETE /shelves/{id}`                | Deletes a shelf; its items stay, without a shelf. Needs `organisation:manage`. 204.                                                                    |
| `GET /collections/{id}/tags`          | The collection's tags (`OrganisationList`), as for shelves.                                                                                            |
| `POST /collections/{id}/tags`         | Adds a tag. Needs `organisation:manage`. 201 `Tag`.                                                                                                    |
| `PATCH /tags/{id}`                    | Renames a tag. Needs `organisation:manage`. 200 `Tag`.                                                                                                 |
| `DELETE /tags/{id}`                   | Deletes a tag and takes it off its items. Needs `organisation:manage`. 204.                                                                            |

The contracts are in `@shelvio/shared/contracts`. A body that breaks `CreateItem` or `UpdateItem` (an empty title, a rating of 6, a barcode with letters) is 400 `request.invalid` with issues pointing into the body. An ISBN that is neither a valid ISBN-10 nor ISBN-13 is 400 `item.invalidIsbn`. A credit with a role the item type doesn't credit is 400 `item.roleNotAllowed`, the same creator twice 400 `item.creatorCreditedTwice`, and an unknown `creatorId` 400 `common.invalid` (`field: credits`). A genre from another item type's list is 400 `item.genreWrongType`, an unknown one 400 `common.invalid` (`field: genreIds`). An empty `query` for `/creators` and a missing or unknown `itemType` for `/genres` and a `/duplicates` query without a well-formed edition ID are 400 `request.invalid`. An `UpdateItem` with another `itemType` than the item's is 400 `common.invalid` (`field: itemType`). Moving an item to its own collection is 400 `item.moveToSameCollection` (`field: collectionId`). A `photoImageId` (create) or `imageId` (`PUT /items/{id}/photo`) that isn't a photo the actor uploaded, or that another item has, is 400 `image.notLinkable`. A shelf or tag of another collection on an item is 400 `organisation.otherCollection`, an unknown one 400 `common.invalid` (`field: shelfId` or `tagIds`). A shelf or tag name taken in the collection, whatever its case, is 409 `shelf.nameTaken` or `tag.nameTaken`; one empty or over 50 characters is 400 `request.invalid`. An unknown, deleted or someone else's collection, item, shelf or tag is 404 `common.notFound`.

`CreateItem` and `UpdateItem` are unions (book | vinyl), which a class can't extend, so their DTOs are declared over `object` and the controller hands the parsed body on with its contract's type.

The HTTP behaviour is tested in the API app (`apps/api/src/app/catalog/items.spec.ts`, `creators.spec.ts`, `duplicates.spec.ts`, `genres.spec.ts`, `organisation.spec.ts`), on an in-process Nest app with a real Postgres.
