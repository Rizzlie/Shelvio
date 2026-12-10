import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { Candidate } from '@shelvio/shared/contracts';
import { codeName, COUNTRY_OPTIONS } from '../code-options';
import type { FormatPart } from '../vinyl-format';

/** What a candidate's row says around its title (UI brief 3.4). */
export interface CandidateRow {
  /** The creators' names, joined by ", "; `''` when there are none. */
  readonly creators: string;
  /** The year, shown as a chip beside the title. */
  readonly year: number | null;
  /** What tells editions apart, in pieces joined by " · ". */
  readonly details: readonly FormatPart[];
}

const filled = (...texts: (string | null)[]): FormatPart[] =>
  texts.filter((text): text is string => !!text).map((text) => ({ text }));

/**
 * A candidate's row: the creators, the year, and a line telling editions apart: a book's
 * publisher, a record's label, catalogue number, country, and whether it is a reissue with its
 * format notes ("mono", "180 g"). Empty values are left out.
 */
export function candidateRow(candidate: Candidate): CandidateRow {
  const creators = candidate.creators.map(({ name }) => name).join(', ');
  if (candidate.itemType === 'book') {
    return { creators, year: candidate.book.year, details: filled(candidate.book.publisher) };
  }
  const { vinyl } = candidate;
  return {
    creators,
    year: vinyl.year,
    details: [
      ...filled(
        vinyl.label,
        vinyl.catalogueNumber,
        vinyl.country && codeName(COUNTRY_OPTIONS, vinyl.country),
      ),
      ...(vinyl.reissue ? [{ key: marker('values.reissue', undefined, 'catalog') }] : []),
      ...filled(vinyl.formatNotes),
    ],
  };
}
