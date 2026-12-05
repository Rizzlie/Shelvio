import { httpResource } from '@angular/common/http';
import { computed, type Signal } from '@angular/core';
import { Genre, type ItemType } from '@shelvio/shared/contracts';
import * as z from 'zod';
import { genresUrl } from './catalog-api';

const Genres = z.array(Genre);

/**
 * The genre list of the item type in `itemType`, as the genre picker offers it: in order, without
 * retired genres. Asks nothing while `itemType` holds `undefined` (the picker isn't open yet), and
 * is empty while the answer is on its way or when it fails. When `itemType` changes, it asks again.
 * Call in an injection context.
 */
export function genreList(itemType: Signal<ItemType | undefined>): Signal<readonly Genre[]> {
  const list = httpResource(
    () => {
      const type = itemType();
      return type ? { url: genresUrl, params: { itemType: type } } : undefined;
    },
    { parse: Genres.parse, defaultValue: [] },
  );
  return computed(() => (list.hasValue() && !list.isLoading() ? list.value() : []));
}
