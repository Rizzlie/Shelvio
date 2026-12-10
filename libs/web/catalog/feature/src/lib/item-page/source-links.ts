import type { ExternalIds } from '@shelvio/shared/contracts';
import { SOURCE_LINKS } from '../sources';

/** One link of the "Źródła" line: its name, a key in the `catalog` scope, and where it goes. */
export interface SourceLink {
  readonly key: string;
  readonly url: string;
}

/**
 * The item page's "Źródła" line (UI brief 3.3): a link to each metadata source the item has an ID
 * for, Biblioteka Narodowa, Open Library, "Dane z Discogs" and MusicBrainz in that order; none for
 * an item entered by hand.
 */
export const sourceLinks = (ids: ExternalIds): readonly SourceLink[] =>
  Object.values(SOURCE_LINKS).flatMap(({ key, url }) => {
    const found = url(ids);
    return found ? [{ key, url: found }] : [];
  });
