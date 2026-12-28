import { ValidationFailed } from '@shelvio/api/errors';
import {
  type Candidate,
  type ItemType,
  type LookupSource,
  normaliseIsbn,
  type SearchCandidates,
} from '@shelvio/shared/contracts';
import type { SourceRequest, SourceResult } from './metadata-source';

/*
 * Which sources a search asks, in what order, and how their records become the list (ticket 22,
 * spec "Metadata Lookup"). Pure: `Lookup` runs the plan.
 */

/** One source a plan asks, and how its records are kept. */
export interface PlanStep {
  readonly source: LookupSource;
  readonly request: SourceRequest<'searchByCode' | 'searchByText'>;
  /** The records that count, in order: a hit is a step with some left. */
  readonly keep: (results: readonly SourceResult[]) => readonly SourceResult[];
}

/**
 * `chain`: the steps one after another, stopping at the first hit, whose records are all the
 * candidates. `parallel`: every step at once, their records joined by `arrange`.
 */
export type SearchPlan =
  | { readonly mode: 'chain'; readonly steps: readonly PlanStep[] }
  | {
      readonly mode: 'parallel';
      readonly steps: readonly PlanStep[];
      readonly arrange: (candidates: readonly Candidate[]) => Candidate[];
    };

/** At most this many records per source in a book text search. */
export const BOOK_TEXT_LIMIT = 20;
/** At most this many vinyl pressings. */
export const VINYL_LIMIT = 25;

const all = (results: readonly SourceResult[]) => results;
const first =
  (limit: number) =>
  (results: readonly SourceResult[]): readonly SourceResult[] =>
    results.slice(0, limit);

const digitsOf = (code: string) => code.replace(/[\s-]/g, '');

/** Pressings most Discogs users have first, at most `VINYL_LIMIT`. */
const byHave = (results: readonly SourceResult[]): readonly SourceResult[] =>
  [...results].sort((a, b) => (b.have ?? 0) - (a.have ?? 0)).slice(0, VINYL_LIMIT);

/** Only pressings whose barcode is exactly `digits`: Discogs also answers near matches. */
const exactBarcode =
  (digits: string) =>
  (results: readonly SourceResult[]): readonly SourceResult[] =>
    byHave(
      results.filter(
        ({ candidate }) =>
          candidate.itemType === 'vinyl' && digitsOf(candidate.vinyl.barcode ?? '') === digits,
      ),
    );

const byCode = (source: LookupSource, code: string, keep: PlanStep['keep'] = all): PlanStep => ({
  source,
  request: { operation: 'searchByCode', input: code },
  keep,
});

const byText = (source: LookupSource, query: string, keep: PlanStep['keep']): PlanStep => ({
  source,
  request: { operation: 'searchByText', input: query },
  keep,
});

/** A Polish ISBN (978-83…, or 83… as ISBN-10). */
export const isPolish = (isbn13: string) => isbn13.startsWith('97883');

/**
 * Polish ISBNs: BN, then e-ISBN, then Open Library; others: Open Library, then BN. The first
 * source with a hit gives every record it has (two BN printings, say).
 */
function bookCodePlan(code: string): SearchPlan {
  const isbn13 = normaliseIsbn(code);
  if (!isbn13) throw new ValidationFailed('lookup.invalidIsbn', { field: 'code' });
  const order: readonly LookupSource[] = isPolish(isbn13)
    ? ['bn', 'eisbn', 'openlibrary']
    : ['openlibrary', 'bn'];
  return { mode: 'chain', steps: order.map((source) => byCode(source, isbn13)) };
}

/** BN's records first, then Polish editions; a later candidate with an ISBN already listed goes. */
function arrangeBooks(candidates: readonly Candidate[]): Candidate[] {
  const rank = (candidate: Candidate) =>
    (candidate.source === 'bn' ? 0 : 2) +
    (candidate.itemType === 'book' && candidate.book.language === 'pl' ? 0 : 1);
  const seen = new Set<string>();
  return [...candidates]
    .sort((a, b) => rank(a) - rank(b))
    .filter((candidate) => {
      const isbn13 = candidate.itemType === 'book' ? candidate.book.isbn13 : null;
      if (!isbn13) return true;
      if (seen.has(isbn13)) return false;
      seen.add(isbn13);
      return true;
    });
}

/** BN and Open Library at once, at most `BOOK_TEXT_LIMIT` each, in one list. */
const bookTextPlan = (query: string): SearchPlan => ({
  mode: 'parallel',
  steps: (['bn', 'openlibrary'] as const).map((source) =>
    byText(source, query, first(BOOK_TEXT_LIMIT)),
  ),
  arrange: arrangeBooks,
});

/** Discogs (vinyl pressings, most owned first), and MusicBrainz only when Discogs has nothing. */
const vinylPlan = (discogs: PlanStep, musicbrainz: PlanStep): SearchPlan => ({
  mode: 'chain',
  steps: [discogs, musicbrainz],
});

/** 12–13 digits are a barcode, matched exactly; anything else is a Discogs text search. */
function vinylCodePlan(code: string): SearchPlan {
  const digits = digitsOf(code);
  if (!/^\d{12,13}$/.test(digits)) return vinylTextPlan(code);
  return vinylPlan(
    byCode('discogs', digits, exactBarcode(digits)),
    byCode('musicbrainz', digits, first(VINYL_LIMIT)),
  );
}

const vinylTextPlan = (query: string): SearchPlan =>
  vinylPlan(byText('discogs', query, byHave), byText('musicbrainz', query, first(VINYL_LIMIT)));

/** A scanned code's type: an EAN-13 starting 978, or 979 but not 9790 (music), is a book. */
export function scannedItemType(code: string): ItemType {
  const digits = digitsOf(code);
  return /^97[89]\d{10}$/.test(digits) && !digits.startsWith('9790') ? 'book' : 'vinyl';
}

const CODE_PLANS = { book: bookCodePlan, vinyl: vinylCodePlan } as const satisfies Record<
  ItemType,
  (code: string) => SearchPlan
>;
const TEXT_PLANS = { book: bookTextPlan, vinyl: vinylTextPlan } as const satisfies Record<
  ItemType,
  (query: string) => SearchPlan
>;

/**
 * The plan for a search. A code without an item type (a scan) takes the type its digits say;
 * a book code that isn't a valid ISBN is `lookup.invalidIsbn`, before any source is asked.
 */
export function planSearch(input: SearchCandidates): SearchPlan {
  if ('code' in input) {
    return CODE_PLANS[input.itemType ?? scannedItemType(input.code)](input.code);
  }
  return TEXT_PLANS[input.itemType](input.query);
}
