/** Supplies the current time as epoch milliseconds. */
export interface Clock {
  now(): number;
}

/** Reads the current system clock. */
export const systemClock: Clock = { now: () => Date.now() };

/** Reads elapsed milliseconds from the process's monotonic clock. */
export const monotonicClock: Clock = { now: () => performance.now() };
