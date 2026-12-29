import { expect, it } from "vitest";
import {
  conditionSchema,
  RULE_EVENTS,
  type Rule,
  ruleSchema,
} from "@/shared/domain/rule";

const rule = {
  name: "Deploy alerts",
  events: ["deployment_failure"],
  conditions: [],
  destinationIds: ["dest"],
  personIds: [],
  mentionHere: false,
  mentionEveryone: false,
  contentTemplate: "",
  titleTemplate: "",
  keepDetails: true,
  active: true,
} satisfies Rule;

it("accepts every eligible event and situation", () => {
  expect(ruleSchema.safeParse({ ...rule, events: RULE_EVENTS }).success).toBe(
    true,
  );
});

it.each(["test", "unknown", "server_threshold"])(
  "does not allow %s as a selection",
  (kind) => {
    expect(ruleSchema.safeParse({ ...rule, events: [kind] }).success).toBe(
      false,
    );
  },
);

it("accepts the name, template and condition limits", () => {
  expect(
    ruleSchema.safeParse({
      ...rule,
      name: "a".repeat(80),
      contentTemplate: "a".repeat(1500),
      titleTemplate: "a".repeat(200),
      conditions: Array.from({ length: 10 }, () => ({
        field: "application",
        operator: "contains",
        value: "site",
      })),
    }).success,
  ).toBe(true);
});

it.each([
  { name: "" },
  { name: "  " },
  { name: "a".repeat(81) },
  { events: [] },
  { destinationIds: [] },
  { destinationIds: [" "] },
  { personIds: [null] },
  { mentionHere: 1 },
  { mentionEveryone: 1 },
  { keepDetails: "true" },
  { active: "false" },
  { contentTemplate: "a".repeat(1501) },
  { titleTemplate: "a".repeat(201) },
  {
    conditions: Array.from({ length: 11 }, () => ({
      field: "project",
      operator: "is",
      value: "site",
    })),
  },
])("rejects invalid rule data %j", (overrides) => {
  expect(ruleSchema.safeParse({ ...rule, ...overrides }).success).toBe(false);
});

it.each([
  { field: "project", operator: "contains", value: "demo" },
  { field: "application", operator: "is", value: "demo" },
  { field: "errorText", operator: "contains", value: "  " },
  { field: "backupSize", operator: "above", value: -1 },
  { field: "backupSize", operator: "below", value: 1.5 },
  { field: "backupSize", operator: "below", value: "500 Mo" },
  { field: "time", operator: "between", value: { from: "24:00", to: "03:00" } },
  { field: "time", operator: "outside", value: "22:00 - 07:00" },
])("rejects an invalid condition %j", (condition) => {
  expect(conditionSchema.safeParse(condition).success).toBe(false);
});
