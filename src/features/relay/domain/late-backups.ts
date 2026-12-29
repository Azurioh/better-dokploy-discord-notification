const MAX_BACKUP_GAP_MS = 26 * 60 * 60 * 1000;

/** Receipt and alert times for a single backup series. */
export type BackupSeries = {
  lastReceivedAt: Date;
  previousReceivedAt: Date | null;
  lastAlertAt: Date | null;
};

function isLate(params: {
  series: BackupSeries;
  now: Date;
  watchSince: Date;
}): boolean {
  const { series, now, watchSince } = params;
  const last = series.lastReceivedAt.getTime();
  const previous = series.previousReceivedAt?.getTime();
  const lastAlert = series.lastAlertAt?.getTime();
  if (
    previous === undefined ||
    (lastAlert !== undefined && lastAlert >= last)
  ) {
    return false;
  }
  const interval = last - previous;
  const silenceStart = Math.max(last, watchSince.getTime());
  return (
    interval >= 0 &&
    interval <= MAX_BACKUP_GAP_MS &&
    now.getTime() - silenceStart >= MAX_BACKUP_GAP_MS
  );
}

/**
 * Finds backup series that are due for one alert for their current silence.
 * @param params Backup series, current instant and the start of the watch.
 * @returns Eligible series with their original data preserved.
 */
export function findLateBackups<T extends BackupSeries>(params: {
  series: readonly T[];
  now: Date;
  watchSince: Date;
}): T[] {
  const { series, now, watchSince } = params;
  return series.filter((candidate) =>
    isLate({ series: candidate, now, watchSince }),
  );
}
