import { computed } from '@angular/core';
import {
  patchState,
  signalMethod,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { Duplicate, type DuplicatesQuery } from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import * as z from 'zod';
import { duplicatesUrl } from './catalog-api';

const Duplicates = z.array(Duplicate);

/**
 * Whether the person already has or wants an edition (ADR 0006): provide it in the view that warns
 * and connect the edition with `forEdition`. `duplicate()` is the item to name, an owned one before
 * a wanted one. None while the edition is `undefined` (nothing is asked), while the answer is on its
 * way and when the check fails: it only warns, so it never stands in the way. The same IDs in a new
 * object ask nothing again.
 */
export const DuplicatesStore = signalStore(
  withState({ edition: undefined as DuplicatesQuery | undefined }),
  withComputed(({ edition }) => ({
    /** The request as text, so equal IDs are the same request. */
    _address: computed(() => {
      const asked = edition();
      return asked && duplicatesUrl(asked);
    }),
  })),
  withHttpResource('found', ({ _address }) => _address(), {
    parse: Duplicates.parse,
    defaultValue: [],
  }),
  withComputed(({ found, foundLoading }) => ({
    /** The first item of the same edition, once the answer has arrived. */
    duplicate: computed((): Duplicate | undefined => (foundLoading() ? undefined : found()[0])),
  })),
  withMethods((store) => ({
    /** The edition to look for, and the item being edited to leave out; `undefined` asks nothing. */
    forEdition: signalMethod((edition: DuplicatesQuery | undefined) => {
      patchState(store, { edition });
    }),
  })),
);
