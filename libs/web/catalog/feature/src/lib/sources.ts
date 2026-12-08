import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { ExternalIds, LookupSource } from '@shelvio/shared/contracts';

/*
 * The metadata sources as the interface knows them, keyed and spelled as the contracts'
 * `LookupSource`: their names (keys in the `catalog` scope) and their record pages.
 */

export const SOURCE_NAMES = {
  bn: marker('sources.bn', undefined, 'catalog'),
  eisbn: marker('sources.eisbn', undefined, 'catalog'),
  openlibrary: marker('sources.openlibrary', undefined, 'catalog'),
  discogs: marker('sources.discogs', undefined, 'catalog'),
  musicbrainz: marker('sources.musicbrainz', undefined, 'catalog'),
} as const satisfies Record<LookupSource, string>;

/** Discogs' page for the release, or else for the master. */
function discogsPage(ids: ExternalIds['discogs']): string | null {
  if (ids?.releaseId != null) return `https://www.discogs.com/release/${ids.releaseId}`;
  if (ids?.masterId != null) return `https://www.discogs.com/master/${ids.masterId}`;
  return null;
}

/**
 * The sources whose records an item links to under "Źródła", in the line's order: what each is
 * called there and its record's page from the item's external IDs, `null` without the ID it needs.
 * e-ISBN has no public record page.
 */
export const SOURCE_LINKS: {
  readonly [S in Exclude<LookupSource, 'eisbn'>]: {
    readonly key: string;
    readonly url: (ids: ExternalIds) => string | null;
  };
} = {
  bn: {
    key: SOURCE_NAMES.bn,
    url: ({ bn }) =>
      bn
        ? `https://katalogi.bn.org.pl/discovery/search?query=any,contains,${encodeURIComponent(bn.recordId)}&vid=48OMNIS_NLOP:NLOP`
        : null,
  },
  openlibrary: {
    key: SOURCE_NAMES.openlibrary,
    url: ({ openLibrary }) =>
      openLibrary?.editionId
        ? `https://openlibrary.org/books/${encodeURIComponent(openLibrary.editionId)}`
        : null,
  },
  discogs: {
    key: marker('sources.discogsCredit', undefined, 'catalog'),
    url: ({ discogs }) => discogsPage(discogs),
  },
  musicbrainz: {
    key: SOURCE_NAMES.musicbrainz,
    url: ({ musicBrainz }) =>
      musicBrainz?.releaseId ? `https://musicbrainz.org/release/${musicBrainz.releaseId}` : null,
  },
};
