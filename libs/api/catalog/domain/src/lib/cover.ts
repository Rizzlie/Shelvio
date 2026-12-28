import type { Lookup } from '@shelvio/api/lookup/domain';
import type { Media } from '@shelvio/api/media/domain';

/** What copying a cover takes: where Metadata Lookup says it is, and Media to store it. */
export interface CoverCopying {
  readonly lookup: Pick<Lookup, 'findCover'>;
  readonly media: Pick<Media, 'storeCoverFromUrl'>;
}

/**
 * Stores the cover of the candidate behind `ref` (ADR-0004): the new image's id, or `null` when
 * the item isn't saved from a candidate, no source has a cover, or anything fails. A cover never
 * stops a save: the item can do without one.
 */
export async function copyCover(
  { lookup, media }: CoverCopying,
  ref: string | null,
): Promise<string | null> {
  if (ref === null) return null;
  try {
    const cover = await lookup.findCover(ref);
    return cover && (await media.storeCoverFromUrl(cover.url));
  } catch {
    return null;
  }
}
