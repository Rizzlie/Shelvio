import { computed } from '@angular/core';
import {
  patchState,
  signalMethod,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { Creator } from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import * as z from 'zod';
import { creatorsUrl } from './catalog-api';

const Creators = z.array(Creator);

/**
 * The existing creators a creator autocomplete offers (ADR 0006): provide it in the
 * autocomplete's component, one per autocomplete, and connect what is typed with `forQuery`.
 * `suggestions()` holds at most 10, by name or sort name, ignoring case and diacritics, those
 * starting with it first. Empty while nothing is typed, while the answer is on its way and when
 * the search fails, so "Utwórz „…”" stays. Typing again cancels the search before.
 */
export const CreatorSuggestionsStore = signalStore(
  withState({ query: '' }),
  withHttpResource(
    'found',
    ({ query }) => {
      const typed = query().trim();
      return typed ? { url: creatorsUrl, params: { query: typed } } : undefined;
    },
    { parse: Creators.parse, defaultValue: [] },
  ),
  withComputed(({ found, foundLoading }) => ({
    /** The creators found for what is typed, once they have arrived; until then, and on failure, none. */
    suggestions: computed((): readonly Creator[] => (foundLoading() ? [] : found())),
  })),
  withMethods((store) => ({
    /** What is typed into the autocomplete; blank asks nothing. */
    forQuery: signalMethod((query: string) => {
      patchState(store, { query });
    }),
  })),
);
