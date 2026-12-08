import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { LookupSource } from '@shelvio/shared/contracts';

/**
 * How each metadata source is named in the interface, keyed and spelled as the contracts'
 * `LookupSource`: keys in the `catalog` scope.
 */
export const SOURCE_NAMES = {
  bn: marker('sources.bn', undefined, 'catalog'),
  eisbn: marker('sources.eisbn', undefined, 'catalog'),
  openlibrary: marker('sources.openlibrary', undefined, 'catalog'),
  discogs: marker('sources.discogs', undefined, 'catalog'),
  musicbrainz: marker('sources.musicbrainz', undefined, 'catalog'),
} as const satisfies Record<LookupSource, string>;
