import type { Clock } from '@shelvio/api/clock';
import type { LookupSource } from '@shelvio/shared/contracts';
import {
  type MetadataSource,
  type SourceAnswers,
  SourceBusy,
  type SourceOperation,
  type SourceRequest,
} from './metadata-source';
import { MovingWindow } from './moving-window';
import { MAX_WAIT_MS, SOURCE_POLICIES } from './source-policies';
import { sleep, unlessAborted, withDeadline } from './timing';

/** The source was not asked: its turn is too far away, it is benched, or no time is left. */
export class SourceSkipped extends Error {
  override readonly name = 'SourceSkipped';

  constructor(source: LookupSource) {
    super(`Not asking ${source} now: rate-limited, benched or out of time`);
  }
}

/**
 * One metadata source, asked within its `SOURCE_POLICIES`: requests over its rate wait up to
 * `MAX_WAIT_MS` for their turn or are skipped, each gets `timeoutMs`, and a source that answered
 * `SourceBusy` is benched until it said to come back. Nothing is retried. The clock says when a
 * turn or a bench comes; waits and timeouts run on timers.
 */
export class ThrottledSource {
  private readonly window: MovingWindow;
  /** Epoch milliseconds; in the past when the source isn't benched. */
  private benchedUntil = 0;

  constructor(
    private readonly name: LookupSource,
    private readonly source: MetadataSource,
    private readonly clock: Clock,
  ) {
    this.window = new MovingWindow(SOURCE_POLICIES[name].rate);
  }

  /**
   * The source's answer. Throws `SourceSkipped` when it wasn't asked, else whatever it failed
   * with, `TimedOut` included. `budget` cuts both the wait and the request short.
   */
  async ask<Operation extends SourceOperation>(
    { operation, input }: SourceRequest<Operation>,
    budget?: AbortSignal,
  ): Promise<SourceAnswers[Operation]> {
    await this.waitForTurn(budget);
    try {
      return await withDeadline(SOURCE_POLICIES[this.name].timeoutMs, (deadline) => {
        const signal = budget ? AbortSignal.any([deadline, budget]) : deadline;
        const reportRemaining = (remaining: number) => this.syncRemaining(remaining);
        return unlessAborted(signal, this.source[operation](input, { signal, reportRemaining }));
      });
    } catch (error) {
      if (error instanceof SourceBusy) {
        this.benchedUntil = Math.max(this.benchedUntil, this.now() + error.retryAfterMs);
      }
      throw error;
    }
  }

  /** Takes the next turn and waits for it, or throws `SourceSkipped`. */
  private async waitForTurn(budget?: AbortSignal): Promise<void> {
    const now = this.now();
    const turn = this.window.nextFree(Math.max(now, this.benchedUntil));
    if (budget?.aborted || turn - now > MAX_WAIT_MS) throw new SourceSkipped(this.name);
    this.window.take(turn);
    if (turn === now) return;
    await sleep(turn - now, budget).catch(() => {
      throw new SourceSkipped(this.name);
    });
    // Benched by another request while this one waited.
    if (this.benchedUntil > turn) throw new SourceSkipped(this.name);
  }

  /** Counts what the source has counted and this process hasn't, as after a restart. */
  private syncRemaining(remaining: number): void {
    const now = this.now();
    this.window.take(now, Math.max(0, this.window.room(now) - remaining));
  }

  private now(): number {
    return this.clock.now().getTime();
  }
}
