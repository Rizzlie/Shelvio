/** At most `requests` in any `perMs` milliseconds. */
export interface Rate {
  readonly requests: number;
  readonly perMs: number;
}

/**
 * Requests counted against a {@link Rate} over a moving window, in memory. Times are epoch
 * milliseconds and may lie ahead: a request waiting for its turn has its place taken already.
 */
export class MovingWindow {
  /** When the latest requests go out, in order; more than `rate.requests` never matter. */
  private taken: readonly number[] = [];

  constructor(private readonly rate: Rate) {}

  /** The first moment from `from` on with room for one more request. */
  nextFree(from: number): number {
    const blocking = this.taken.at(-this.rate.requests);
    return blocking === undefined ? from : Math.max(from, blocking + this.rate.perMs);
  }

  /** Counts `requests` at `at`. */
  take(at: number, requests = 1): void {
    this.taken = [...this.taken, ...Array<number>(requests).fill(at)]
      .sort((a, b) => a - b)
      .slice(-this.rate.requests);
  }

  /** How many more requests fit in the window ending at `now`, those waiting counted. */
  room(now: number): number {
    const used = this.taken.filter((at) => at > now - this.rate.perMs).length;
    return this.rate.requests - used;
  }
}
