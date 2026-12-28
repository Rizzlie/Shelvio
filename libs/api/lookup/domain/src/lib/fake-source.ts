import { sleep } from '@shelvio/api/clock';
import { type Candidate, parseCandidateRef } from '@shelvio/shared/contracts';
import type { GenreHints } from './genre-suggestions';
import {
  type FullRecord,
  type MetadataSource,
  SourceBusy,
  type SourceCall,
  type SourceResult,
} from './metadata-source';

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
  /** Where its cover is; none by default. */
  readonly cover?: string;
  /** The source's genres for it, by their own names; none by default. */
  readonly genreHints?: GenreHints;
}

/** How a fake source behaves: its outages, its slowness and its rate limiting. */
export interface FakeBehaviour {
  /** Codes and texts (as typed, compared folded) it fails on. */
  readonly on?: readonly string[];
  /** Fails on everything. */
  readonly always?: boolean;
  /** Fails as a 429 with this `Retry-After`, rather than as an outage. */
  readonly retryAfterMs?: number;
  /** How long it takes to answer or fail; over its timeout, it never does. */
  readonly delayMs?: number;
  /** How many requests it says are left, as Discogs' remaining-count header does. */
  readonly remaining?: number;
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
    private readonly behaviour: FakeBehaviour = {},
  ) {}

  async searchByCode(code: string, call: SourceCall): Promise<readonly SourceResult[]> {
    await this.behave(code, call);
    return this.records.filter((record) => ownCodes(record).includes(code)).map(summary);
  }

  async searchByText(query: string, call: SourceCall): Promise<readonly SourceResult[]> {
    await this.behave(query, call);
    const words = fold(query).split(/\s+/);
    return this.records
      .filter((record) => words.every((word) => searchable(record).includes(word)))
      .map(summary);
  }

  async getCandidate(sourceId: string, call: SourceCall): Promise<FullRecord | null> {
    await this.behave(sourceId, call);
    const record = this.record(sourceId);
    return record
      ? { candidate: { ...record.candidate, detail: 'full' }, genreHints: record.genreHints ?? {} }
      : null;
  }

  async findCover(sourceId: string, call: SourceCall): Promise<{ url: string } | null> {
    await this.behave(sourceId, call);
    const url = this.record(sourceId)?.cover;
    return url ? { url } : null;
  }

  private record(sourceId: string): FakeRecord | undefined {
    return this.records.find(
      ({ candidate }) => parseCandidateRef(candidate.ref)?.sourceId === sourceId,
    );
  }

  /** Takes its time, reports what is left, and fails when told to. */
  private async behave(input: string, { signal, reportRemaining }: SourceCall): Promise<void> {
    const { on = [], always = false, retryAfterMs, delayMs, remaining } = this.behaviour;
    if (delayMs) await sleep(delayMs, signal);
    if (remaining !== undefined) reportRemaining(remaining);
    if (always || on.some((failing) => fold(failing) === fold(input))) {
      throw retryAfterMs === undefined
        ? new Error(`Fake source failed for "${input}"`)
        : new SourceBusy(retryAfterMs);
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
    discogsImageUrl = null,
  }: FakeCandidateFields & {
    readonly discogsReleaseUrl?: string | null;
    readonly discogsImageUrl?: string | null;
  },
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
  discogsImageUrl,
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
