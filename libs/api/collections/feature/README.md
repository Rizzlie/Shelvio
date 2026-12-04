# api-collections-feature

`@shelvio/api/collections/feature` (`scope:api`, `type:feature`): the Collections & Access module's Nest module and thin controller over `@shelvio/api/collections/domain`.

`CollectionsModule.forRootAsync({ imports, useFactory })` takes the database and the clock. The API app wires it in `apps/api/src/app/collections/collections.wiring.ts` and passes the Identity module in `imports`, because the routes sit behind `SessionGuard`. The module exports `Collections`, so modules such as Catalog can inject it and ask it about access.

## Routes (under `/api`, all behind `SessionGuard`)

| Route                      | What it does                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `GET /collections`         | The actor's collections (`CollectionList`), in Polish alphabetical order by name.                    |
| `POST /collections`        | Creates a collection from `CreateCollection` (`{ name }`) with the actor as Owner. 201 `Collection`. |
| `GET /collections/{id}`    | One collection (`Collection`: `{ id, name, role }`).                                                 |
| `PATCH /collections/{id}`  | Renames it from `RenameCollection` (`{ name }`). Owner only. 200 `Collection`.                       |
| `DELETE /collections/{id}` | Deletes it (soft, ADR-0003). Owner only. 204.                                                        |

The contracts are in `@shelvio/shared/contracts`. A name is trimmed, then must be 1–80 characters; otherwise the answer is 400 `request.invalid` with an issue at `['body', 'name']`. An `{id}` that isn't a UUID is 400 `request.invalid`. An unknown, deleted or someone else's collection is 404 `common.notFound`.

The HTTP behaviour is tested in the API app (`apps/api/src/app/collections/collections.spec.ts`), on an in-process Nest app with a real Postgres.
