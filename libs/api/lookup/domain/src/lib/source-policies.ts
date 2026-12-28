import type { LookupSource } from '@shelvio/shared/contracts';
import type { Rate } from './moving-window';

/** How gently one source is asked, and how long it may take. */
export interface SourcePolicy {
  /** What the source allows, or what is polite. */
  readonly rate: Rate;
  /** How long one request may take. */
  readonly timeoutMs: number;
}

/** Per source, shared by everyone searching (map ticket 22). Assumes a single API instance. */
export const SOURCE_POLICIES = {
  bn: { rate: { requests: 2, perMs: 1000 }, timeoutMs: 5000 },
  eisbn: { rate: { requests: 2, perMs: 1000 }, timeoutMs: 8000 },
  openlibrary: { rate: { requests: 3, perMs: 1000 }, timeoutMs: 5000 },
  discogs: { rate: { requests: 60, perMs: 60_000 }, timeoutMs: 5000 },
  musicbrainz: { rate: { requests: 1, perMs: 1000 }, timeoutMs: 5000 },
} as const satisfies Record<LookupSource, SourcePolicy>;

/** The longest a request waits for its turn; a source further away is skipped. */
export const MAX_WAIT_MS = 2000;

/** The longest a whole search takes, whatever its sources do. */
export const SEARCH_BUDGET_MS = 12_000;

/** The longest looking for one cover takes, whatever its sources do. */
export const COVER_BUDGET_MS = 12_000;
