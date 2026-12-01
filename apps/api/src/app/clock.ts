import { systemClock } from '@shelvio/api/clock';

/** Injection token for the API's {@link import('@shelvio/api/clock').Clock}; tests replace it. */
export const CLOCK = Symbol('CLOCK');

export const clockProvider = { provide: CLOCK, useValue: systemClock };
