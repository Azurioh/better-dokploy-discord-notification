const LOCALE = "fr-FR";
const DAY_MS = 86_400_000;

function localDay(params: {
  calendar: Intl.DateTimeFormat;
  timestamp: number;
}): number {
  const { calendar, timestamp } = params;
  const parts = calendar.formatToParts(timestamp);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return Date.UTC(Number(year), Number(month) - 1, Number(day));
}

/** Formats a French date and 24-hour time relative to the configured local day. */
export function formatTime(params: {
  timestamp: number;
  now: number;
  timeZone: string;
  compact?: boolean;
}): string {
  const { timestamp, now, timeZone, compact } = params;
  const calendar = new Intl.DateTimeFormat(LOCALE, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone,
  });
  const hour = new Intl.DateTimeFormat(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(timestamp);
  const elapsed =
    localDay({ calendar, timestamp: now }) - localDay({ calendar, timestamp });
  if (elapsed === 0) {
    return compact ? hour : `aujourd’hui à ${hour}`;
  }
  if (elapsed === DAY_MS) {
    return compact ? `Hier, ${hour}` : `hier à ${hour}`;
  }
  if (compact) {
    const year = new Intl.DateTimeFormat(LOCALE, { year: "numeric", timeZone });
    const date = new Intl.DateTimeFormat(LOCALE, {
      day: "numeric",
      month: "short",
      year: year.format(timestamp) === year.format(now) ? undefined : "numeric",
      timeZone,
    });
    return `${date.format(timestamp)}, ${hour}`;
  }
  const date = new Intl.DateTimeFormat(LOCALE, { dateStyle: "long", timeZone });
  return `le ${date.format(timestamp)} à ${hour}`;
}
