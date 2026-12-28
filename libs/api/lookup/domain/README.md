# api-lookup-domain

`@shelvio/api/lookup/domain` (`scope:api`, `type:domain`): the Metadata Lookup module's domain operations (ADR-0001, map ticket 22). Candidates from the metadata sources that prefill a new item once (ADR-0004). Plain TypeScript with no Nest imports; the REST adapter is in `@shelvio/api/lookup/feature`. Answers are kept in memory for 10 minutes and never stored: Catalog stores what the person saves.

## Operations

`new Lookup({ sources, clock, coverOrigins, logger })`, where `sources` holds one `MetadataSource` per `LookupSource` (`bn`, `eisbn`, `openlibrary`, `discogs`, `musicbrainz`). Lookups need authentication only, no collection permission.

- `searchCandidates(actor, { itemType?, code } | { itemType, query })` → `CandidateSearch`: `summary` candidates and, in the order asked, each source's status (`hit`, `miss`, `failed`, `skipped`). A source that throws or takes too long is `failed`, one that wasn't asked is `skipped`, and the search carries on without it. The web app shows "not found" when there are no candidates and some source said `miss`, and "unavailable" when none did (`searchOutcome`).
- `getCandidate(ref)` → the `full` candidate behind `ref` (`source:sourceId`), with `suggestedGenres`: the Shelvio genre slugs its source's genres map to (see below). `NotFound('common.notFound')` for a string that isn't a reference or a record its source doesn't have; a failing or skipped source throws its error.
- `findCover(ref)` → `CandidateCover` (`{ url } | null`): where the candidate's cover is at its source, for the picker to show and for Media to copy on save. See "Covers".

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

`MetadataSource` is the seam: `searchByCode`, `searchByText` (answering `SourceResult`s: a `summary` candidate and Discogs' "have"), `getCandidate`, `findCover`. Each gets its input and a `SourceCall`: a `signal` to pass to `fetch`, and `reportRemaining` for a remaining-count header. A 429 or 503 with a `Retry-After` is thrown as `SourceBusy(retryAfterMs)`. One adapter per source parses that source's answers into the shared `Candidate` (tickets 16–20). `getCandidate` answers a `FullRecord`: the candidate and its `genreHints`, the source's own genre names.

## Covers (`cover-plan.ts`, `cover-origins.ts`)

Not every source has covers that may be stored (ADR-0004), so `planCover` names the ones to ask, until one has it: for a Polish ISBN e-ISBN, then Open Library; for any other Open Library; for a vinyl record MusicBrainz, which leads to the Cover Art Archive. The candidate's own source is asked by its record, another one finds the edition by the ISBN-13 or barcode first. A candidate a recent search found isn't read again for this. A source that fails counts as having no cover, and the whole takes at most 12 s (`COVER_BUDGET_MS`).

`COVER_ORIGINS` lists, per source, the origins its covers may come from, redirects included (`https://*.archive.org` is every host under a domain). `findCover` refuses and logs any other URL, and Media checks every redirect against the same list, so a source can't point the server at another host (SSRF). BN has no covers and Discogs' may not be stored, so both lists are empty: a Discogs candidate carries its live picture (`discogsImageUrl`) for the picker only. The e2e entrypoint alone replaces the list, with its loopback fixture server.

## Throttling and timeouts (`throttled-source.ts`)

`Lookup` asks every source through a `ThrottledSource`, by the table in `source-policies.ts`. All of it is in process memory and assumes a single API instance (map ticket 22).

| Source       | At most          | Timeout |
| ------------ | ---------------- | ------- |
| BN           | 2 a second       | 5 s     |
| e-ISBN       | 2 a second       | 8 s     |
| Open Library | 3 a second       | 5 s     |
| Discogs      | 60 in any minute | 5 s     |
| MusicBrainz  | 1 a second       | 5 s     |

- **Rate**: a moving window (`MovingWindow`) over searches and candidate reads together. A request over it waits for its turn, at most 2 s (`MAX_WAIT_MS`); further away, the source is `skipped`.
- **Remaining count**: a source that reports fewer requests left than counted here is believed, so a restart learns the real state.
- **Benching**: after `SourceBusy` the source isn't asked until its `Retry-After` has passed. A request within 2 s of that moment waits for it; any other is `skipped`, and so is one that was already waiting for an earlier turn.
- **Budget**: a whole search answers within 12 s (`SEARCH_BUDGET_MS`): the source being asked then is `failed`, those after it `skipped`. Nothing is retried.

## Limit per person (`search-limit.ts`)

One person may search 30 times in any minute (`SEARCHES_PER_PERSON`), answers from the cache included; then `TooManyRequests('lookup.tooManySearches')`. A refused search, one with an invalid ISBN and reading a candidate don't count.

## Cache (`answer-cache.ts`)

`AnswerCache` keeps what the sources answered for 10 minutes, at most 1000 answers (the one used longest ago goes first), in process memory and shared by everyone. The key is source, operation and normalised input: `bn:searchByCode:9788308049181`; a text ignores case and spacing. Misses are kept, failures and skips are not. A kept answer costs none of the source's rate and is given even while the source is benched, so saving an item reads the previewed candidate from here.

## Genre suggestions (`genre-suggestions.ts`)

`suggestGenres(source, hints)` maps a record's genre hints onto Shelvio genre slugs with in-code tables (map ticket 06): Discogs genres by exact name, a deciding style replacing the broad genre (Rock + Heavy Metal → `metal`; `rock` kept only beside a plainly rock style such as Hard Rock; "Folk, World, & Country" without a deciding style → `folk`); MusicBrainz genres by exact name; Open Library subjects by keyword rules over normalised text (lowercase, no diacritics; whole words, or a stem such as `fantast*` starting a word). BN and e-ISBN gain their tables with their adapters. Unmatched values are dropped and logged through `logger.log`; source genre names never leave the module.

`FakeSource` answers from a scripted list of `FakeRecord`s (built with `fakeBook` and `fakeVinyl`), failing on chosen inputs or always, slowly, as a 429 with a `Retry-After`, or reporting how many requests are left (`FakeBehaviour`). Tests use it directly. `fakeSources()` is the scripted catalogue behind `LOOKUP_SOURCES=fake`, with a code or text for every case the spec lists (`FAKE_CATALOGUE`: a Polish ISBN in BN, two BN printings, an e-ISBN-only ISBN, a foreign ISBN in Open Library, a book text, a vinyl barcode with several pressings and a near match, a vinyl text, a metal record whose styles suggest two genres, a MusicBrainz-only barcode, codes nobody knows, and inputs every source fails on). A `FakeRecord` may carry `genreHints`, its source's genres by their own names, and a `cover`. `fakeSources({ coverOrigin })` gives three records covers on the e2e fixture server, one of which never answers; without an origin none has one.

## Tests

`lookup.spec.ts` runs the operations over fake sources: routing for every kind of input, stopping at the first hit, two BN printings, text ordering and the ISBN collapse, the exact barcode filter and "have" ordering, the MusicBrainz fallback, the statuses, the genres a full candidate suggests, and which source's cover is found. `cover-origins.spec.ts` covers what the origins let through. `resilience.spec.ts` runs them on Vitest's fake time: the cache, waiting and skipping by rate, the remaining count, benching, timeouts, the 12 s budget and the limit per person. `genre-suggestions.spec.ts` covers the mapping tables: Discogs' deciding styles, MusicBrainz names, Open Library keyword rules and unmatched values dropped. Run `nx test api-lookup-domain`.
