/**
 * Where the API reads the time (spec "Seams": the clock), so tests can move it. Production code
 * that compares or stores times takes a `Clock` instead of calling `new Date()`.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** One day in milliseconds, for the API's daily windows (sessions, jobs, the orphan sweep). */
export const DAY_MS = 24 * 60 * 60_000;
