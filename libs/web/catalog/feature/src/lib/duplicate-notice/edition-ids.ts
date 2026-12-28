import type { EditionIds, ExternalIds } from '@shelvio/shared/contracts';

/**
 * What the duplicate check looks for: the ISBN-13 and the releases among the source IDs.
 * `undefined` when there is neither, so nothing is checked.
 */
export function editionIds(
  isbn13: string | null,
  { discogs, musicBrainz }: ExternalIds,
): EditionIds | undefined {
  const ids: EditionIds = {
    ...(isbn13 && { isbn13 }),
    ...(discogs?.releaseId && { discogsReleaseId: discogs.releaseId }),
    ...(musicBrainz?.releaseId && { musicbrainzReleaseId: musicBrainz.releaseId }),
  };
  return Object.keys(ids).length ? ids : undefined;
}
