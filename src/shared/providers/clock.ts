/** Supplies the current time as epoch milliseconds. */
export interface Clock {
  now(): number;
}

/** Reads the current system clock. */
export const systemClock: Clock = { now: () => Date.now() };
