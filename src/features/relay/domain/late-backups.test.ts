import { expect, it } from "vitest";
import {
  type BackupSeries,
  findLateBackups,
} from "@/features/relay/domain/late-backups";

const HOUR_MS = 60 * 60 * 1000;
const ANCHOR = Date.parse("2026-12-29T00:00:00Z");
const DAILY = {
  key: "daily",
  lastReceivedAt: atHour(0),
  previousReceivedAt: atHour(-24),
  lastAlertAt: null,
};

function atHour(offset: number): Date {
  return new Date(ANCHOR + offset * HOUR_MS);
}

function late(params: {
  series: BackupSeries;
  hour: number;
  watchHour: number;
}) {
  return findLateBackups({
    series: [params.series],
    now: atHour(params.hour),
    watchSince: atHour(params.watchHour),
  });
}

it("alerts a daily backup only at 26 hours after its last outcome", () => {
  expect(late({ series: DAILY, hour: 25.99, watchHour: -40 })).toEqual([]);
  expect(late({ series: DAILY, hour: 26, watchHour: -40 })).toEqual([DAILY]);
  expect(
    late({
      series: { ...DAILY, previousReceivedAt: atHour(-26) },
      hour: 26,
      watchHour: -40,
    }),
  ).toHaveLength(1);
});

it("does not alert for a weekly series or a first message", () => {
  expect(
    late({
      series: { ...DAILY, previousReceivedAt: atHour(-24 * 7) },
      hour: 200,
      watchHour: -40,
    }),
  ).toEqual([]);
  expect(
    late({
      series: { ...DAILY, previousReceivedAt: null },
      hour: 200,
      watchHour: -40,
    }),
  ).toEqual([]);
});

it("starts counting silence at the later watch time after downtime", () => {
  expect(late({ series: DAILY, hour: 55, watchHour: 30 })).toEqual([]);
  expect(late({ series: DAILY, hour: 56, watchHour: 30 })).toEqual([DAILY]);
});

it("raises one alert per silence and allows another after new messages", () => {
  const alerted = { ...DAILY, lastAlertAt: atHour(26) };
  expect(late({ series: alerted, hour: 120, watchHour: -40 })).toEqual([]);
  const resumed = {
    ...alerted,
    lastReceivedAt: atHour(96),
    previousReceivedAt: atHour(72),
  };
  expect(late({ series: resumed, hour: 122, watchHour: -40 })).toEqual([
    resumed,
  ]);
});

it("ignores an out-of-order previous time", () => {
  expect(
    late({
      series: { ...DAILY, previousReceivedAt: atHour(1) },
      hour: 120,
      watchHour: -40,
    }),
  ).toEqual([]);
});
