const RETRY_DELAY_MS = [5_000, 30_000, 120_000, 600_000, 1_800_000];
const JITTER_FRACTION = 0.1;

/** Longest time a rate-limited delivery can remain pending. */
export const MAX_RATE_LIMIT_AGE_MS = 24 * 60 * 60 * 1000;

/** Returns the next transient-failure delay or null when the allowance is used. */
export function retryDelay(input: {
  previousAttempts: number;
  random: number;
}): number | null {
  const base = RETRY_DELAY_MS[input.previousAttempts];
  if (base === undefined) {
    return null;
  }
  const bounded = Math.max(0, Math.min(1, input.random));
  return Math.round(base * (1 + bounded * JITTER_FRACTION));
}
