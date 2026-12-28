# api-lookup-feature

`@shelvio/api/lookup/feature` (`scope:api`, `type:feature`): the Metadata Lookup module's Nest module and its thin controller over `@shelvio/api/lookup/domain`.

`LookupModule.forRootAsync({ imports, useFactory })` takes the metadata sources, the cover origins and the clock, and exports `Lookup` for Catalog. The API app wires it in `apps/api/src/app/lookup/lookup.wiring.ts`, where the sources are the `METADATA_SOURCES` provider, chosen by `LOOKUP_SOURCES`: `fake` is the scripted catalogue (`fakeSources`; refused when `NODE_ENV=production`, always set by the e2e entrypoint), `real` the live adapters, each a placeholder that fails until its ticket (16–20) builds it.

## Routes (under `/api`, behind `SessionGuard`)

| Route                                 | What it does                                                                                                                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /lookups/search`                | `SearchCandidates` (`{ itemType?, code }` or `{ itemType, query }`) → 200 `CandidateSearch`. 400 `lookup.invalidIsbn` for a book code that isn't an ISBN; 429 `lookup.tooManySearches` over 30 searches a minute per person. |
| `GET /lookups/candidates/{ref}`       | The full `Candidate` behind `ref` (`source:sourceId`). 404 `common.notFound` for a record the source doesn't have.                                                                                                           |
| `GET /lookups/candidates/{ref}/cover` | `CandidateCover`: `{ url }` of the candidate's cover at its source, or JSON `null`. 404 as above.                                                                                                                            |

Without a session all are 401. The HTTP behaviour is tested in the API app (`apps/api/src/app/lookup/lookups.spec.ts`), on an in-process Nest app with the fake and the real sources.
