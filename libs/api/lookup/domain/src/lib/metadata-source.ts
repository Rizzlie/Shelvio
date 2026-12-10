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

/**
 * The seam to one metadata source (ADR-0001): one adapter per source, which parses the source's
 * answers (MARC, ONIX, JSON) into the shared `Candidate`. A source that can't answer throws; the
 * orchestrator reports it `failed` and carries on with the others. Fakes implement it too
 * (`FakeSource`, `fakeSources`), so tests and e2e never call live services.
 */
export interface MetadataSource {
  /** Records for an ISBN-13 (book sources) or a barcode's digits (vinyl sources). */
  searchByCode(code: string): Promise<readonly SourceResult[]>;
  /** Records for a title, a creator, a catalogue number: whatever the person typed. */
  searchByText(query: string): Promise<readonly SourceResult[]>;
  /** One of its records in full, or `null` when it has no such record. */
  getCandidate(sourceId: string): Promise<FullRecord | null>;
  /** Where the record's cover may be fetched from, or `null` when it has none (ticket 15). */
  findCover(sourceId: string): Promise<{ url: string } | null>;
}

/** Every source, each behind its adapter: the real ones, or the fakes. */
export type MetadataSources = { readonly [Source in LookupSource]: MetadataSource };
