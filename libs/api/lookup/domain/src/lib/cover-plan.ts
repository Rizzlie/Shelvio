import {
  type Candidate,
  type ItemType,
  type LookupSource,
  parseCandidateRef,
} from '@shelvio/shared/contracts';
import { isPolish } from './routing';

/*
 * Which sources are asked for a candidate's cover, and how each knows the edition (ADR-0004).
 * Pure: `Lookup` follows the plan until a source has one.
 */

/** One source asked for the cover: by its own record, or by the edition's code. */
export type CoverStep =
  | { readonly source: LookupSource; readonly sourceId: string }
  | { readonly source: LookupSource; readonly code: string };

/** The candidate's ISBN-13 or barcode: what other sources know the same edition by. */
export const codeOf = (candidate: Candidate): string | null =>
  candidate.itemType === 'book' ? candidate.book.isbn13 : candidate.vinyl.barcode;

/** The sources with covers that may be stored, in order, by item type and code. */
const COVER_SOURCES: {
  readonly [Type in ItemType]: (code: string | null) => readonly LookupSource[];
} = {
  book: (isbn13) => (isbn13 && !isPolish(isbn13) ? ['openlibrary'] : ['eisbn', 'openlibrary']),
  vinyl: () => ['musicbrainz'],
};

/**
 * Books: e-ISBN for a Polish ISBN, then Open Library; vinyl records: MusicBrainz, which leads to
 * the Cover Art Archive. The candidate's own source is asked by its record, another one by the
 * code, and left out when the candidate has none.
 */
export function planCover(candidate: Candidate): readonly CoverStep[] {
  const own = parseCandidateRef(candidate.ref);
  const code = codeOf(candidate);
  return COVER_SOURCES[candidate.itemType](code).flatMap((source): CoverStep[] => {
    if (own?.source === source) return [{ source, sourceId: own.sourceId }];
    return code ? [{ source, code }] : [];
  });
}
