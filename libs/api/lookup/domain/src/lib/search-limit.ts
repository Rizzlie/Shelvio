import type { Clock } from '@shelvio/api/clock';
import { TooManyRequests } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import { MovingWindow, type Rate } from './moving-window';

/** How often one person may search (map ticket 22). */
export const SEARCHES_PER_PERSON: Rate = { requests: 30, perMs: 60_000 };

/**
 * Counts each person's searches in process memory, so one person can't use up the sources' rates
 * for everyone. A person's window stays until a restart: a few dozen numbers each.
 */
export class SearchLimit {
  private readonly windows = new Map<Actor['userId'], MovingWindow>();

  constructor(private readonly clock: Clock) {}

  /** Counts a search, or throws `lookup.tooManySearches`; a refused search doesn't count. */
  count({ userId }: Actor): void {
    const now = this.clock.now().getTime();
    const window = this.windows.get(userId) ?? new MovingWindow(SEARCHES_PER_PERSON);
    if (window.nextFree(now) > now) throw new TooManyRequests('lookup.tooManySearches');
    window.take(now);
    this.windows.set(userId, window);
  }
}
