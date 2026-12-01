import type { Clock } from '../lib/clock';

/** A {@link Clock} that stands still unless the test moves it. */
export class FakeClock implements Clock {
  private current: number;

  constructor(start: Date | string = '2026-11-20T12:00:00Z') {
    this.current = new Date(start).getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current += ms;
  }
}
