# api-lookup-domain

`@shelvio/api/lookup/domain` (`scope:api`, `type:domain`): the Metadata Lookup module's domain operations (ADR-0001, map ticket 22). Candidates from the metadata sources that prefill a new item once (ADR-0004). Plain TypeScript with no Nest imports; the REST adapter is in `@shelvio/api/lookup/feature`. Nothing here is stored: Catalog stores what the person saves.

## Operations

`new Lookup({ sources })`, where `sources` holds one `MetadataSource` per `LookupSource` (`bn`, `eisbn`, `openlibrary`, `discogs`, `musicbrainz`). Lookups need authentication only, no collection permission.

- `searchCandidates({ itemType?, code } | { itemType, query })` → `CandidateSearch`: `summary` candidates and, in the order asked, each asked source's status (`hit`, `miss`, `failed`). A source that throws is `failed` and the search carries on without it. The web app shows "not found" when there are no candidates and some source said `miss`, and "unavailable" when none did (`searchOutcome`).
- `getCandidate(ref)` → the `full` candidate behind `ref` (`source:sourceId`). `NotFound('common.notFound')` for a string that isn't a reference or a record its source doesn't have; a failing source throws its error.

## Routing (`routing.ts`)

`planSearch` turns a search into a plan, which `Lookup` runs: a `chain` (one source after another, stopping at the first hit, all of whose records are the candidates; fields of different sources are never merged) or `parallel` (all at once, joined).

| Search                              | Plan                                                                                                                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Book code                           | Normalised as an ISBN (hyphens, spaces, ISBN-10); not an ISBN → `ValidationFailed('lookup.invalidIsbn', { field: 'code' })` before any source. Polish (97883…): BN → e-ISBN → Open Library; others: Open Library → BN. |
| Book text                           | BN and Open Library in parallel, at most 20 records each; BN first, then Polish editions; a candidate whose ISBN-13 is already listed is dropped.                                                                      |
| Vinyl code of 12–13 digits          | Discogs by barcode, kept only when the barcode's digits match exactly, most "have" first, at most 25; MusicBrainz only when Discogs has nothing or fails.                                                              |
| Vinyl text, or any other vinyl code | Discogs text search, most "have" first, at most 25; MusicBrainz only when Discogs has nothing or fails.                                                                                                                |
| Code without `itemType` (a scan)    | An EAN-13 starting 978, or 979 but not 9790, is a book code; anything else a vinyl code (`scannedItemType`).                                                                                                           |

## Sources

`MetadataSource` is the seam: `searchByCode`, `searchByText` (answering `SourceResult`s: a `summary` candidate and Discogs' "have"), `getCandidate`, `findCover`. One adapter per source parses that source's answers into the shared `Candidate` (tickets 16–20).

`FakeSource` answers from a scripted list of `FakeRecord`s (built with `fakeBook` and `fakeVinyl`), failing on chosen inputs or always. Tests use it directly. `fakeSources()` is the scripted catalogue behind `LOOKUP_SOURCES=fake`, with a code or text for every case the spec lists (`FAKE_CATALOGUE`: a Polish ISBN in BN, two BN printings, an e-ISBN-only ISBN, a foreign ISBN in Open Library, a book text, a vinyl barcode with several pressings and a near match, a vinyl text, a MusicBrainz-only barcode, codes nobody knows, and inputs every source fails on).

## Tests

`lookup.spec.ts` runs the operations over fake sources: routing for every kind of input, stopping at the first hit, two BN printings, text ordering and the ISBN collapse, the exact barcode filter and "have" ordering, the MusicBrainz fallback and the statuses. Run `nx test api-lookup-domain`.
