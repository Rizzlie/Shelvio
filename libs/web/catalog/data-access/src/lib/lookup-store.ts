import { HttpClient } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import {
  Candidate,
  CandidateCover,
  CandidateSearch,
  type ErrorCode,
  type SearchCandidatesRequest,
  searchOutcome,
} from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import { problemOf } from '@shelvio/web/shared/i18n';
import { catchError, from, map, mergeMap, type Observable, of, scan, startWith } from 'rxjs';
import { candidateCoverUrl, candidateUrl, lookupSearchUrl } from './catalog-api';

/**
 * Where a search stands: nothing asked (`idle`), on its way (`searching`), candidates `found`,
 * `notFound` (no candidates, some source said it has none), `unavailable` (no candidates and no
 * source could say: never shown as "not found"), or refused by the API: `invalidIsbn`, or
 * `tooManySearches` when the person searched too often.
 */
export type SearchState =
  'idle' | 'searching' | 'found' | 'notFound' | 'unavailable' | 'invalidIsbn' | 'tooManySearches';

/** What the API's refusals read as; any other failure is `unavailable`. */
const REFUSALS: Partial<Record<ErrorCode, SearchState>> = {
  'lookup.invalidIsbn': 'invalidIsbn',
  'lookup.tooManySearches': 'tooManySearches',
};

/** Where candidates' covers are at their sources, by `ref`; only those found. */
type CoverUrls = ReadonlyMap<string, string>;

const NO_COVERS: CoverUrls = new Map();

/**
 * How many covers are looked for at once. The sources allow a few requests a second, and one that
 * would wait too long for its turn is skipped, so a long list is asked about bit by bit.
 */
const COVERS_AT_ONCE = 2;

/** Discogs' own picture of a candidate, shown live and never stored (ADR-0004). */
const discogsImageOf = (candidate: Candidate): string | null =>
  candidate.itemType === 'vinyl' ? candidate.discogsImageUrl : null;

/**
 * The covers of `refs`, in the list's order, growing as each is found. A candidate without one,
 * or whose cover can't be looked for, is left out.
 */
const findCovers = (http: HttpClient, refs: readonly string[]): Observable<CoverUrls> =>
  from(refs).pipe(
    mergeMap(
      (ref) =>
        http.get(candidateCoverUrl(ref)).pipe(
          map((answer) => ({ ref, url: CandidateCover.parse(answer)?.url })),
          catchError(() => of({ ref, url: undefined })),
        ),
      COVERS_AT_ONCE,
    ),
    scan((covers, { ref, url }) => (url ? new Map(covers).set(ref, url) : covers), NO_COVERS),
    startWith(NO_COVERS),
  );

/**
 * Szukaj's search and its chosen candidate (ADR 0006): provide it in the view that searches.
 * `search` asks the metadata sources (again, even for the same text); `results()` are the summary
 * candidates and `state()` where the search stands. `select` picks a candidate: `selected()` is its
 * summary at once, then the full candidate once the API has answered. `pictures()` are the
 * candidates' pictures at their sources, which arrive after the results. A failed search reads as
 * `unavailable`, so the person can try again or add the item by hand.
 */
export const LookupStore = signalStore(
  withState({
    /** A fresh object per search, so the same text asks again. */
    request: undefined as { readonly body: SearchCandidatesRequest } | undefined,
    selectedRef: undefined as string | undefined,
  }),
  withHttpResource(
    'answer',
    ({ request }) => {
      const asked = request();
      return asked ? { url: lookupSearchUrl, method: 'POST', body: asked.body } : undefined;
    },
    { parse: CandidateSearch.parse },
  ),
  withHttpResource(
    'candidate',
    ({ selectedRef }) => {
      const ref = selectedRef();
      return ref ? candidateUrl(ref) : undefined;
    },
    { parse: Candidate.parse },
  ),
  withComputed(({ request, answer, answerLoading, answerError, candidate, selectedRef }) => {
    const results = computed((): readonly Candidate[] =>
      answerLoading() ? [] : (answer()?.candidates ?? []),
    );
    return {
      /** The summary candidates of the last search, in the API's order. */
      results,
      state: computed((): SearchState => {
        if (!request()) return 'idle';
        if (answerLoading()) return 'searching';
        const error = answerError();
        if (error) {
          const code = problemOf(error)?.code;
          return (code && REFUSALS[code]) ?? 'unavailable';
        }
        const found = answer();
        return found ? searchOutcome(found) : 'searching';
      }),
      /** The chosen candidate: in full once it has arrived, its summary until then. */
      selected: computed((): Candidate | undefined => {
        const ref = selectedRef();
        if (!ref) return undefined;
        const full = candidate();
        return full?.ref === ref ? full : results().find((summary) => summary.ref === ref);
      }),
    };
  }),
  withProps(({ results }, http = inject(HttpClient)) => ({
    /** Looked for once the results are in; a new search drops what is still on its way. */
    _covers: rxResource({
      // Always a list, as a resource without params would let the last one's requests go on.
      params: () =>
        results()
          .filter((candidate) => !discogsImageOf(candidate))
          .map(({ ref }) => ref),
      stream: ({ params }) => findCovers(http, params),
      defaultValue: NO_COVERS,
    }),
  })),
  withComputed(({ results, _covers }) => ({
    /** Where each candidate's cover is, by `ref`: what saving it copies. */
    covers: _covers.value.asReadonly(),
    /** The picture to show for each candidate, by `ref`: Discogs' own live one, or its cover. */
    pictures: computed(
      (): CoverUrls =>
        new Map(
          results().flatMap((candidate) => {
            const url = discogsImageOf(candidate) ?? _covers.value().get(candidate.ref);
            return url ? [[candidate.ref, url] as const] : [];
          }),
        ),
    ),
  })),
  withMethods((store) => ({
    /** Asks the sources; the previous results and choice go. */
    search(body: SearchCandidatesRequest): void {
      patchState(store, { request: { body }, selectedRef: undefined });
    },
    /** Asks the same again: "Spróbuj ponownie". */
    retry(): void {
      const asked = store.request();
      if (asked) patchState(store, { request: { body: asked.body } });
    },
    /** Picks one of the results for the preview. */
    select(ref: string): void {
      patchState(store, { selectedRef: ref });
    },
    /** Back to the results, without a choice. */
    deselect(): void {
      patchState(store, { selectedRef: undefined });
    },
    /** Forgets the search and the choice, for the next item. */
    clear(): void {
      patchState(store, { request: undefined, selectedRef: undefined });
    },
  })),
);
