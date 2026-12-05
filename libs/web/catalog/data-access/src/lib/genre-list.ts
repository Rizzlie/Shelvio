import { httpResource } from '@angular/common/http';
import { computed, type Signal } from '@angular/core';
import { Genre, type ItemType } from '@shelvio/shared/contracts';
import * as z from 'zod';
import { genresUrl } from './catalog-api';

const Genres = z.array(Genre);

/**
 * The genre list of the item type `itemType` gives, as the genre picker offers it: in order,
 * without retired genres. Asks nothing while `itemType` gives `undefined` (the picker isn't open
 * yet), and is empty while the answer is on its way or when it fails. Another type asks again.
 * Call in an injection context.
 */
export function genreList(itemType: () => ItemType | undefined): Signal<readonly Genre[]> {
  const list = httpResource(
    () => {
      const type = itemType();
      return type ? { url: genresUrl, params: { itemType: type } } : undefined;
    },
    { parse: Genres.parse, defaultValue: [] },
  );
  return computed(() => (list.hasValue() && !list.isLoading() ? list.value() : []));
}
