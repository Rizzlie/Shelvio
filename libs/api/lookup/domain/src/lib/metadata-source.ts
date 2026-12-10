import type { Candidate, LookupSource } from '@shelvio/shared/contracts';

/** One record a source found, with what the orchestrator orders by. */
export interface SourceResult {
  /** A `summary` candidate. */
  readonly candidate: Candidate;
  /** How many Discogs users have the release ("have"); vinyl pressings are ordered by it. */
  readonly have?: number;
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
  /** The `full` candidate of one of its records, or `null` when it has no such record. */
  getCandidate(sourceId: string): Promise<Candidate | null>;
  /** Where the record's cover may be fetched from, or `null` when it has none (ticket 15). */
  findCover(sourceId: string): Promise<{ url: string } | null>;
}

/** Every source, each behind its adapter: the real ones, or the fakes. */
export type MetadataSources = { readonly [Source in LookupSource]: MetadataSource };
