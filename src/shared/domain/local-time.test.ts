import { expect, it } from "vitest";
import {
  formatLocalTime,
  isWithinTimeRange,
  parseTimeRange,
} from "@/shared/domain/local-time";

const PARIS = "Europe/Paris";

it.each([
  ["2026-03-29T00:59:00Z", "01:59"],
  ["2026-03-29T01:00:00Z", "03:00"],
  ["2026-10-25T00:30:00Z", "02:30"],
  ["2026-10-25T01:30:00Z", "02:30"],
  ["2026-12-29T23:00:00Z", "00:00"],
])("formats %s at the correct Paris wall time", (date, time) => {
  expect(formatLocalTime({ date: new Date(date), timeZone: PARIS })).toBe(time);
});

it.each(["22:60 - 07:00", "24:00 - 07:00", "2:00 - 07:00", "22:00", ""])(
  "rejects malformed ranges %s",
  (text) => {
    expect(parseTimeRange(text)).toBeNull();
  },
);

it("parses an overnight range and includes both bounds", () => {
  const range = { from: "22:00", to: "07:00" };
  expect(parseTimeRange(" 22:00 - 07:00 ")).toEqual(range);
  for (const time of ["22:00", "00:00", "07:00"]) {
    expect(isWithinTimeRange({ time, range })).toBe(true);
  }
  for (const time of ["07:01", "12:00", "21:59"]) {
    expect(isWithinTimeRange({ time, range })).toBe(false);
  }
});
