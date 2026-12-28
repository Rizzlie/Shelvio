import { computed } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import {
  Candidate,
  CandidateSearch,
  type ErrorCode,
  type SearchCandidatesRequest,
  searchOutcome,
} from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import { problemOf } from '@shelvio/web/shared/i18n';
import { candidateUrl, lookupSearchUrl } from './catalog-api';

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

/**
 * Szukaj's search and its chosen candidate (ADR 0006): provide it in the view that searches.
 * `search` asks the metadata sources (again, even for the same text); `results()` are the summary
 * candidates and `state()` where the search stands. `select` picks a candidate: `selected()` is its
 * summary at once, then the full candidate once the API has answered. A failed search reads as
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
