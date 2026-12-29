import { expect, it } from "vitest";
import { parseActivitySearch } from "@/features/activity/presentation/activity.search";

it("keeps the failures filter and falls back to all messages for unknown values", () => {
  expect(parseActivitySearch({ filtre: "echecs", other: true })).toEqual({
    filtre: "echecs",
  });
  expect(parseActivitySearch({ filtre: "other" })).toEqual({});
  expect(parseActivitySearch({})).toEqual({});
});
