import type { Candidate, LookupSource } from '@shelvio/shared/contracts';
import type { GenreHints } from './genre-suggestions';

/** One record a source found, with what the orchestrator orders by. */
export interface SourceResult {
  /** A `summary` candidate. */
  readonly candidate: Candidate;
  /** How many Discogs users have the release ("have"); vinyl pressings are ordered by it. */
  readonly have?: number;
}

/** One record read in full: its candidate, and the source's genres for it, by their own names. */
export interface FullRecord {
  /** A `full` candidate, its `suggestedGenres` left empty: the orchestrator maps `genreHints`. */
  readonly candidate: Candidate;
  /** The source's genres for the record, which `suggestGenres` maps onto Shelvio slugs. */
  readonly genreHints: GenreHints;
}

/** What each of a source's operations answers. */
export interface SourceAnswers {
  /** Records for an ISBN-13 (book sources) or a barcode's digits (vinyl sources). */
  searchByCode: readonly SourceResult[];
  /** Records for a title, a creator, a catalogue number: whatever the person typed. */
  searchByText: readonly SourceResult[];
  /** One of its records in full, by its source ID, or `null` when it has no such record. */
  getCandidate: FullRecord | null;
  /** Where the record's cover is, at one of the source's `CoverOrigins`, or `null` for none. */
  findCover: { url: string } | null;
}
export type SourceOperation = keyof SourceAnswers;

/** One question to a source, as data. */
export interface SourceRequest<Operation extends SourceOperation = SourceOperation> {
  readonly operation: Operation;
  /** The code, the text or the source ID. */
  readonly input: string;
}

/** What a source is given with each request. */
export interface SourceCall {
  /** Aborts when the request's time is up: pass it to `fetch`. */
  readonly signal: AbortSignal;
  /**
   * Reports how many requests the source says are left (`X-Discogs-Ratelimit-Remaining`): a
   * whole number, so report nothing when the header is missing or unreadable.
   */
  readonly reportRemaining: (requests: number) => void;
}

/**
 * A source's 429 or 503 with a `Retry-After`, seconds or a date, turned into milliseconds: it is
 * left alone for that long. Without a readable one, throw an ordinary error.
 */
export class SourceBusy extends Error {
  override readonly name = 'SourceBusy';

  constructor(readonly retryAfterMs: number) {
    super(`Busy for ${retryAfterMs} ms`);
  }
}

/**
 * The seam to one metadata source (ADR-0001): one adapter per source, which parses the source's
 * answers (MARC, ONIX, JSON) into the shared `Candidate`. A source that can't answer throws
 * (`SourceBusy` when it says when to come back); the orchestrator reports it `failed` and carries
 * on with the others. Rates, timeouts and benching are not the adapter's concern
 * (`ThrottledSource`). Fakes implement it too (`FakeSource`, `fakeSources`), so tests and e2e
 * never call live services.
 */
export type MetadataSource = {
  readonly [Operation in SourceOperation]: (
    input: string,
    call: SourceCall,
  ) => Promise<SourceAnswers[Operation]>;
};

/** Every source, each behind its adapter: the real ones, or the fakes. */
export type MetadataSources = { readonly [Source in LookupSource]: MetadataSource };
