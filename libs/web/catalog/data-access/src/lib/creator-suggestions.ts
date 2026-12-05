import { httpResource } from '@angular/common/http';
import { computed, type Signal } from '@angular/core';
import { Creator } from '@shelvio/shared/contracts';
import * as z from 'zod';
import { creatorsUrl } from './catalog-api';

const Creators = z.array(Creator);

/**
 * The existing creators matching what is typed into a creator autocomplete, as `query` holds it: at most 10, by name
 * or sort name, ignoring case and diacritics, those starting with it first. Empty while nothing
 * is typed or the answer is on its way; a failed search offers none, so "Utwórz „…”" stays.
 * Typing again cancels the search before. Call in an injection context.
 */
export function creatorSuggestions(query: Signal<string>): Signal<readonly Creator[]> {
  const found = httpResource(
    () => {
      const typed = query().trim();
      return typed ? { url: creatorsUrl, params: { query: typed } } : undefined;
    },
    { parse: Creators.parse, defaultValue: [] },
  );
  return computed(() => (found.hasValue() && !found.isLoading() ? found.value() : []));
}
