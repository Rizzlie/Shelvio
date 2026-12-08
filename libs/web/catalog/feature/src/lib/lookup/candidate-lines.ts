import type { Candidate } from '@shelvio/shared/contracts';
import { codeName, COUNTRY_OPTIONS } from '../code-options';
import { type FormatPart, vinylFormatParts } from '../vinyl-format';

/** One line under a candidate's title: its pieces, joined by " · ". */
export type CandidateLine = readonly FormatPart[];

const filled = (...texts: (string | number | null)[]): FormatPart[] =>
  texts.filter((text) => text !== null && text !== '').map((text) => ({ text: String(text) }));

/**
 * What a candidate's row says under its title (UI brief 3.4): the creators and the year, and for a
 * record a second line telling its pressings apart: label and catalogue number, country, format.
 * Empty values are left out, and so is a line with nothing in it.
 */
export function candidateLines(candidate: Candidate): readonly CandidateLine[] {
  const creators = candidate.creators.map(({ name }) => name).join(', ');
  if (candidate.itemType === 'book') return [filled(creators, candidate.book.year)];
  const { vinyl } = candidate;
  const pressing = [vinyl.label, vinyl.catalogueNumber].filter(Boolean).join(' ');
  return [
    filled(creators, vinyl.year),
    [
      ...filled(pressing, vinyl.country && codeName(COUNTRY_OPTIONS, vinyl.country)),
      ...vinylFormatParts(vinyl),
    ],
  ].filter((line) => line.length > 0);
}
