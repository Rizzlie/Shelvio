import { type Candidate, parseCandidateRef } from '@shelvio/shared/contracts';
import type { GenreHints } from './genre-suggestions';
import type { FullRecord, MetadataSource, SourceResult } from './metadata-source';

/** One record a fake source holds: its full candidate and what finds it. */
export interface FakeRecord {
  /** The `full` candidate; searches answer it as a `summary`. */
  readonly candidate: Candidate;
  /** Discogs' "have". */
  readonly have?: number;
  /**
   * The codes it answers, as a real source's near matches do; by default its ISBN-13 or its
   * barcode.
   */
  readonly codes?: readonly string[];
  /** The source's genres for it, by their own names; none by default. */
  readonly genreHints?: GenreHints;
}

/** What makes a fake source fail, as an outage would. */
export interface FakeFailures {
  /** Codes and texts (as typed, compared folded) it fails on. */
  readonly on?: readonly string[];
  /** Fails on everything. */
  readonly always?: boolean;
}

/** Lowercase without diacritics, so "lodz" finds "Łódź". */
const fold = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').trim();

const ownCodes = ({ candidate, codes }: FakeRecord): readonly string[] =>
  codes ??
  [candidate.itemType === 'book' ? candidate.book.isbn13 : candidate.vinyl.barcode].filter(
    (code): code is string => !!code,
  );

/** The text a record is found by: title, creators, label and catalogue number. */
const searchable = ({ candidate }: FakeRecord): string =>
  fold(
    [
      candidate.title,
      ...candidate.creators.map(({ name }) => name),
      ...(candidate.itemType === 'vinyl'
        ? [candidate.vinyl.label, candidate.vinyl.catalogueNumber]
        : []),
    ].join(' '),
  );

const summary = ({ candidate, have }: FakeRecord): SourceResult => ({
  candidate: { ...candidate, detail: 'summary' },
  have,
});

/**
 * A metadata source answering from a scripted list, for tests and for `LOOKUP_SOURCES=fake`
 * (`fakeSources`). A code finds the records that answer it; a text finds those whose title,
 * creators, label or catalogue number hold every word of it, ignoring case and diacritics.
 */
export class FakeSource implements MetadataSource {
  constructor(
    private readonly records: readonly FakeRecord[],
    private readonly failures: FakeFailures = {},
  ) {}

  async searchByCode(code: string): Promise<readonly SourceResult[]> {
    this.failOn(code);
    return this.records.filter((record) => ownCodes(record).includes(code)).map(summary);
  }

  async searchByText(query: string): Promise<readonly SourceResult[]> {
    this.failOn(query);
    const words = fold(query).split(/\s+/);
    return this.records
      .filter((record) => words.every((word) => searchable(record).includes(word)))
      .map(summary);
  }

  async getCandidate(sourceId: string): Promise<FullRecord | null> {
    this.failOn(sourceId);
    const record = this.records.find(
      ({ candidate }) => parseCandidateRef(candidate.ref)?.sourceId === sourceId,
    );
    return record
      ? { candidate: { ...record.candidate, detail: 'full' }, genreHints: record.genreHints ?? {} }
      : null;
  }

  async findCover(sourceId: string): Promise<{ url: string } | null> {
    this.failOn(sourceId);
    return null;
  }

  private failOn(input: string): void {
    const { on = [], always = false } = this.failures;
    if (always || on.some((failing) => fold(failing) === fold(input))) {
      throw new Error(`Fake source failed for "${input}"`);
    }
  }
}

/** A book's fields as a fake record gives them: any left out are empty. */
type FakeBookFields = Partial<Extract<Candidate, { itemType: 'book' }>['book']>;
/** A vinyl record's fields as a fake record gives them: any left out are empty. */
type FakeVinylFields = Partial<Extract<Candidate, { itemType: 'vinyl' }>['vinyl']>;

/** What every fake candidate is given; the rest is filled in. */
interface FakeCandidateFields {
  readonly ref: string;
  readonly title: string;
  readonly creators?: Candidate['creators'];
  readonly externalIds?: Candidate['externalIds'];
}

const sourceOf = (ref: string) => {
  const parsed = parseCandidateRef(ref);
  if (!parsed) throw new Error(`Not a candidate reference: ${ref}`);
  return parsed.source;
};

/** A full book candidate for a fake source, from the fields that matter. */
export const fakeBook = (
  { ref, title, creators = [], externalIds = {} }: FakeCandidateFields,
  book: FakeBookFields = {},
): Candidate => ({
  ref,
  source: sourceOf(ref),
  detail: 'full',
  title,
  creators,
  externalIds,
  suggestedGenres: [],
  itemType: 'book',
  book: {
    subtitle: null,
    publisher: null,
    year: null,
    language: null,
    pageCount: null,
    series: null,
    volumeNumber: null,
    binding: null,
    isbn13: null,
    ...book,
  },
});

/** A full vinyl candidate for a fake source, from the fields that matter. */
export const fakeVinyl = (
  {
    ref,
    title,
    creators = [],
    externalIds = {},
    discogsReleaseUrl = null,
  }: FakeCandidateFields & { readonly discogsReleaseUrl?: string | null },
  vinyl: FakeVinylFields = {},
): Candidate => ({
  ref,
  source: sourceOf(ref),
  detail: 'full',
  title,
  creators,
  externalIds,
  suggestedGenres: [],
  itemType: 'vinyl',
  discogsReleaseUrl,
  vinyl: {
    label: null,
    catalogueNumber: null,
    country: null,
    year: null,
    originalYear: null,
    discCount: null,
    size: null,
    speed: null,
    releaseKind: null,
    reissue: false,
    formatNotes: null,
    barcode: null,
    ...vinyl,
  },
});
