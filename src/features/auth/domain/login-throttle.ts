const MINUTE_MS = 60_000;
/** Length of the rolling login window in milliseconds. */
export const LOGIN_WINDOW_MS = 15 * MINUTE_MS;
const CLIENT_LIMIT = 5;
const GLOBAL_LIMIT = 100;

type Attempt = Readonly<{ clientKey: string; attemptedAt: number }>;

/** Returns the number of minutes to wait for both login limits to clear. */
export function loginWaitMinutes(params: {
  attempts: readonly Attempt[];
  clientKey: string;
  now: number;
}): number {
  const { attempts, clientKey, now } = params;
  const recent = attempts
    .filter(({ attemptedAt }) => attemptedAt > now - LOGIN_WINDOW_MS)
    .sort((left, right) => left.attemptedAt - right.attemptedAt);
  const own = recent.filter((attempt) => attempt.clientKey === clientKey);
  const globalUnlock = recent.at(-GLOBAL_LIMIT)?.attemptedAt;
  const clientUnlock = own.at(-CLIENT_LIMIT)?.attemptedAt;
  const oldest = Math.max(globalUnlock ?? -Infinity, clientUnlock ?? -Infinity);
  return Math.max(0, Math.ceil((oldest + LOGIN_WINDOW_MS - now) / MINUTE_MS));
}
