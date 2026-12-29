import { expect, it } from "vitest";
import { seriesKey } from "@/features/relay/domain/series-key";
import { detectSituations } from "@/features/relay/domain/situations";
import type { EventOutcome, Situation } from "@/shared/domain/dokploy-event";
import { eventFixture } from "@/shared/testing/event-builder";

const FAILURE = eventFixture({
  kind: "deployment_failure",
  outcome: "failure",
  project: "boutique",
  application: "api",
});
const SUCCESS = eventFixture({
  ...FAILURE,
  kind: "deployment_success",
  outcome: "success",
});
const FAILURE_STREAKS: [string, EventOutcome[], Situation[]][] = [
  ["first failure", [], []],
  ["second failure", ["failure"], []],
  ["third failure", ["failure", "failure"], ["repeated_failures"]],
  ["fourth failure", ["failure", "failure", "failure"], []],
  ["first failure after a reset", ["success", "failure", "failure"], []],
  [
    "third failure of a new streak",
    ["failure", "failure", "success", "failure"],
    ["repeated_failures"],
  ],
];

it.each(FAILURE_STREAKS)(
  "detects repeated failures only at the %s",
  (_description, history, expected) => {
    expect(
      detectSituations({ event: FAILURE, previousOutcomes: history }),
    ).toEqual(expected);
  },
);

it("detects the first success after a failure", () => {
  expect(
    detectSituations({
      event: SUCCESS,
      previousOutcomes: ["failure", "success"],
    }),
  ).toEqual(["back_to_normal"]);
  expect(
    detectSituations({
      event: SUCCESS,
      previousOutcomes: ["success", "failure"],
    }),
  ).toEqual([]);
  expect(detectSituations({ event: SUCCESS, previousOutcomes: [] })).toEqual(
    [],
  );
});

it("keeps backup failure out of a deployment series", () => {
  const previous = [
    eventFixture({ ...FAILURE, kind: "database_backup_failure" }),
  ];
  const outcomes = previous
    .filter((event) => seriesKey(event) === seriesKey(SUCCESS))
    .flatMap((event) => (event.outcome ? [event.outcome] : []));
  expect(
    detectSituations({ event: SUCCESS, previousOutcomes: outcomes }),
  ).toEqual([]);
});

it("does not raise recovery for an event outside a series", () => {
  expect(
    detectSituations({
      event: { ...SUCCESS, kind: "docker_cleanup" },
      previousOutcomes: ["failure"],
    }),
  ).toEqual([]);
});
