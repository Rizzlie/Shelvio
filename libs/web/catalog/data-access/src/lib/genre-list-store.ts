import { computed } from '@angular/core';
import {
  patchState,
  signalMethod,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { Genre, type ItemType } from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import * as z from 'zod';
import { genresUrl } from './catalog-api';

const Genres = z.array(Genre);

/**
 * The genre picker's list (ADR 0006): provide it in the picker's component and connect the item
 * type with `forItemType`. `genres()` is the type's list in order, without retired genres, asked
 * again when the type changes. Nothing is asked while the type is `undefined` (the picker isn't
 * open yet); the list is empty while the answer is on its way and when it fails.
 */
export const GenreListStore = signalStore(
  withState({ itemType: undefined as ItemType | undefined }),
  withHttpResource(
    'list',
    ({ itemType }) => {
      const type = itemType();
      return type ? { url: genresUrl, params: { itemType: type } } : undefined;
    },
    { parse: Genres.parse, defaultValue: [] },
  ),
  withComputed(({ list, listLoading, listStatus }) => ({
    /** The type's genres, once they have arrived; until then, and on failure, none. */
    genres: computed((): readonly Genre[] => (listLoading() ? [] : list())),
    /** Whether the asked list has arrived or failed: `genres()` is then all there will be. */
    settled: computed(() => listStatus() === 'resolved' || listStatus() === 'error'),
  })),
  withMethods((store) => ({
    /** The item type whose list to offer; `undefined` asks nothing. */
    forItemType: signalMethod((itemType: ItemType | undefined) => {
      patchState(store, { itemType });
    }),
  })),
);
