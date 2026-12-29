import { describe, expect, it } from "vitest";
import { formatTime } from "@/shared/ui/format-time";

describe("formatTime", () => {
  const now = Date.parse("2026-03-29T22:30:00Z");
  const timeZone = "Europe/Paris";

  it.each([
    ["2026-03-29T22:02:00Z", "aujourd’hui à 00:02"],
    ["2026-03-28T23:15:00Z", "hier à 00:15"],
    ["2026-03-28T22:15:00Z", "le 28 mars 2026 à 23:15"],
  ])(
    "formats %s across the local daylight saving transition",
    (event, text) => {
      expect(formatTime({ timestamp: Date.parse(event), now, timeZone })).toBe(
        text,
      );
    },
  );

  it.each([
    ["2026-03-29T22:02:00Z", "00:02"],
    ["2026-03-28T23:15:00Z", "Hier, 00:15"],
    ["2026-03-26T03:11:00Z", "26 mars, 04:11"],
    ["2025-12-26T03:11:00Z", "26 déc. 2025, 04:11"],
    ["2025-12-31T23:30:00Z", "1 janv., 00:30"],
  ])("formats the compact local date and time for %s", (event, text) => {
    expect(
      formatTime({
        timestamp: Date.parse(event),
        now,
        timeZone,
        compact: true,
      }),
    ).toBe(text);
  });
});
