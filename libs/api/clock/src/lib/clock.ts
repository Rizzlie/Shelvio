/**
 * Where the API reads the time (spec "Seams": the clock), so tests can move it. Production code
 * that compares or stores times takes a `Clock` instead of calling `new Date()`.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
