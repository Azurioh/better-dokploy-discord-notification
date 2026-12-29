const CLOCK_TEXT = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";
const CLOCK_RANGE = new RegExp(`^(${CLOCK_TEXT})\\s*-\\s*(${CLOCK_TEXT})$`);
/** Pattern for a complete local time input in HH:MM. */
export const LOCAL_TIME_PATTERN = new RegExp(`^${CLOCK_TEXT}$`);

/** Inclusive local wall-clock endpoints. */
export type LocalTimeRange = { from: string; to: string };

/**
 * Parses the time range input used by rule conditions.
 * @param text A start and end time separated by a hyphen.
 * @returns The two times or null for invalid input.
 */
export function parseTimeRange(text: string): LocalTimeRange | null {
  const match = CLOCK_RANGE.exec(text.trim());
  return match ? { from: match[1], to: match[2] } : null;
}

/**
 * Formats an instant in the requested time zone.
 * @param params The instant and IANA time zone.
 * @returns Local HH:MM or null if either input is invalid.
 */
export function formatLocalTime(params: {
  date: Date;
  timeZone: string;
}): string | null {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: params.timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(params.date);
  } catch {
    return null;
  }
}

/**
 * Checks the inclusive endpoints of a local time range.
 * @param params Time and range in HH:MM.
 * @returns Whether the local time is covered, including an overnight range.
 */
export function isWithinTimeRange(params: {
  time: string;
  range: LocalTimeRange;
}): boolean {
  const {
    time,
    range: { from, to },
  } = params;
  if (from <= to) {
    return time >= from && time <= to;
  }
  return time >= from || time <= to;
}
