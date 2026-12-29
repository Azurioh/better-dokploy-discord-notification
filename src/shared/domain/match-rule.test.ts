import { describe, expect, it } from "vitest";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import { fieldsAvailableFor, matchesRule } from "@/shared/domain/match-rule";
import {
  RULE_EVENTS,
  type Rule,
  type RuleCondition,
} from "@/shared/domain/rule";
import { eventFixture } from "@/shared/testing/event-builder";

const PARIS = "Europe/Paris";
const RULE: Rule = {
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
};

const EXAMPLE = eventFixture({
  kind: "deployment_failure",
  outcome: "failure",
  project: " boutique ",
  environmentName: " Production ",
  application: "front SITE",
  server: "Principal EU",
  volume: "uploads-data",
  errorText: "Connection TIMEOUT",
  serviceType: " Application ",
  databaseType: "postgres",
  backupSizeBytes: 100,
});

function matches(params: {
  condition: RuleCondition;
  event: RelayEvent;
}): boolean {
  return matchesRule({
    rule: { ...RULE, conditions: [params.condition] },
    event: params.event,
    timeZone: PARIS,
  });
}

function historyEvent(params: {
  time: string;
  details: Partial<RelayEvent>;
}): RelayEvent {
  return eventFixture({
    receivedAt: new Date(`2026-12-29T${params.time}:00+01:00`),
    ...params.details,
  });
}

const EQUALITY = [
  ["project", "BOUTIQUE"],
  ["environment", "production"],
  ["serviceType", "application"],
  ["databaseType", "PostgreSQL"],
] as const;
const CONTAINMENT = [
  ["application", "site"],
  ["server", "principal"],
  ["volume", "DATA"],
  ["errorText", "timeout"],
] as const;

describe("matchesRule", () => {
  it.each(EQUALITY)(
    "matches equality and rejects missing %s, even for negation",
    (field, value) => {
      expect(
        matches({
          condition: { field, operator: "is", value },
          event: EXAMPLE,
        }),
      ).toBe(true);
      expect(
        matches({
          condition: { field, operator: "is", value: "unrelated" },
          event: EXAMPLE,
        }),
      ).toBe(false);
      expect(
        matches({
          condition: { field, operator: "is_not", value },
          event: EXAMPLE,
        }),
      ).toBe(false);
      expect(
        matches({
          condition: { field, operator: "is_not", value: "unrelated" },
          event: EXAMPLE,
        }),
      ).toBe(true);
      expect(
        matches({
          condition: { field, operator: "is_not", value },
          event: eventFixture({ kind: EXAMPLE.kind }),
        }),
      ).toBe(false);
    },
  );

  it.each(CONTAINMENT)(
    "matches substring conditions on %s and rejects missing fields",
    (field, value) => {
      expect(
        matches({
          condition: { field, operator: "contains", value },
          event: EXAMPLE,
        }),
      ).toBe(true);
      expect(
        matches({
          condition: { field, operator: "contains", value: "unrelated" },
          event: EXAMPLE,
        }),
      ).toBe(false);
      expect(
        matches({
          condition: { field, operator: "not_contains", value },
          event: EXAMPLE,
        }),
      ).toBe(false);
      expect(
        matches({
          condition: { field, operator: "not_contains", value: "unrelated" },
          event: EXAMPLE,
        }),
      ).toBe(true);
      expect(
        matches({
          condition: { field, operator: "not_contains", value },
          event: eventFixture({ kind: EXAMPLE.kind }),
        }),
      ).toBe(false);
    },
  );

  it.each([
    ["mongo", "MongoDB"],
    ["MySQL", " mysql "],
    ["mariadb", "MariaDB"],
  ])("normalizes database type %s", (databaseType, value) => {
    expect(
      matches({
        condition: { field: "databaseType", operator: "is", value },
        event: { ...EXAMPLE, databaseType },
      }),
    ).toBe(true);
  });

  it("uses strict byte comparisons and treats a missing size as false", () => {
    expect(
      matches({
        condition: { field: "backupSize", operator: "above", value: 99 },
        event: EXAMPLE,
      }),
    ).toBe(true);
    expect(
      matches({
        condition: { field: "backupSize", operator: "above", value: 100 },
        event: EXAMPLE,
      }),
    ).toBe(false);
    expect(
      matches({
        condition: { field: "backupSize", operator: "below", value: 101 },
        event: EXAMPLE,
      }),
    ).toBe(true);
    expect(
      matches({
        condition: { field: "backupSize", operator: "below", value: 100 },
        event: EXAMPLE,
      }),
    ).toBe(false);
    expect(
      matches({
        condition: { field: "backupSize", operator: "below", value: 101 },
        event: { ...EXAMPLE, backupSizeBytes: null },
      }),
    ).toBe(false);
  });

  it.each([
    ["2026-03-28T21:00:00Z", true],
    ["2026-03-29T00:59:00Z", true],
    ["2026-03-29T01:00:00Z", true],
    ["2026-03-29T05:00:00Z", true],
    ["2026-03-29T05:01:00Z", false],
    ["2026-10-25T00:30:00Z", true],
    ["2026-10-25T01:30:00Z", true],
    ["2026-10-25T20:59:00Z", false],
  ])(
    "matches overnight ranges across daylight-saving changes at %s",
    (instant, inside) => {
      const event = { ...EXAMPLE, receivedAt: new Date(instant) };
      const value = { from: "22:00", to: "07:00" };
      expect(
        matches({
          condition: { field: "time", operator: "between", value },
          event,
        }),
      ).toBe(inside);
      expect(
        matches({
          condition: { field: "time", operator: "outside", value },
          event,
        }),
      ).toBe(!inside);
    },
  );

  it("rejects an unavailable wall time for a negative time condition", () => {
    expect(
      matches({
        condition: {
          field: "time",
          operator: "outside",
          value: { from: "22:00", to: "07:00" },
        },
        event: { ...EXAMPLE, receivedAt: new Date(NaN) },
      }),
    ).toBe(false);
  });

  it("requires an active rule, a selected kind or situation and every condition", () => {
    expect(matchesRule({ rule: RULE, event: EXAMPLE, timeZone: PARIS })).toBe(
      true,
    );
    expect(
      matchesRule({
        rule: { ...RULE, active: false },
        event: EXAMPLE,
        timeZone: PARIS,
      }),
    ).toBe(false);
    const rule: Rule = {
      ...RULE,
      events: ["repeated_failures"],
      conditions: [
        { field: "project", operator: "is", value: "boutique" },
        { field: "application", operator: "contains", value: "site" },
      ],
    };
    expect(matchesRule({ rule, event: EXAMPLE, timeZone: PARIS })).toBe(false);
    const event: RelayEvent = { ...EXAMPLE, situations: ["repeated_failures"] };
    expect(matchesRule({ rule, event, timeZone: PARIS })).toBe(true);
    expect(
      matchesRule({
        rule,
        event: { ...event, application: "other" },
        timeZone: PARIS,
      }),
    ).toBe(false);
  });

  it("matches the ten-message preview and its preset selections", () => {
    const history = [
      historyEvent({
        time: "14:32",
        details: {
          kind: "deployment_success",
          project: "boutique",
          application: "api",
          environmentName: "Production",
          serviceType: "Application",
        },
      }),
      historyEvent({
        time: "14:08",
        details: {
          kind: "deployment_failure",
          project: "boutique",
          application: "site",
          environmentName: "Production",
          serviceType: "Application",
          errorText: "ERR_PNPM_OUTDATED_LOCKFILE",
        },
      }),
      historyEvent({
        time: "13:51",
        details: {
          kind: "deployment_failure",
          project: "blog",
          application: "web",
          environmentName: "Préproduction",
          serviceType: "Compose",
          errorText: "build timeout",
        },
      }),
      historyEvent({
        time: "11:47",
        details: {
          kind: "deployment_success",
          project: "blog",
          application: "web",
          environmentName: "Préproduction",
          serviceType: "Compose",
        },
      }),
      historyEvent({
        time: "03:10",
        details: {
          kind: "database_backup_failure",
          project: "blog",
          application: "mysql",
          databaseType: "MySQL",
          errorText: "connection timeout",
        },
      }),
      historyEvent({
        time: "03:00",
        details: {
          kind: "database_backup_success",
          project: "boutique",
          application: "postgres",
          databaseType: "PostgreSQL",
        },
      }),
      historyEvent({
        time: "02:30",
        details: {
          kind: "volume_backup_success",
          project: "boutique",
          application: "photos",
          volume: "boutique-data",
          serviceType: "Application",
          backupSizeBytes: 820 * 1024 ** 2,
        },
      }),
      historyEvent({
        time: "02:15",
        details: {
          kind: "dokploy_backup_success",
          backupSizeBytes: 140 * 1024 ** 2,
        },
      }),
      historyEvent({
        time: "02:00",
        details: { kind: "docker_cleanup", server: "principal" },
      }),
      eventFixture({
        receivedAt: new Date("2026-12-28T18:05:00+01:00"),
        kind: "deployment_failure",
        project: "blog",
        application: "web",
        environmentName: "Production",
        serviceType: "Compose",
        errorText: "port already allocated",
      }),
    ];
    const initial: Rule = {
      ...RULE,
      conditions: [
        { field: "environment", operator: "is", value: "Production" },
      ],
    };
    const hits = history.filter((event) =>
      matchesRule({ event, rule: initial, timeZone: PARIS }),
    );
    expect(hits).toEqual([history[1], history[9]]);
    const allSuccesses = RULE_EVENTS.filter((kind) =>
      kind.endsWith("_success"),
    );
    const allFailures = RULE_EVENTS.filter((kind) => kind.endsWith("_failure"));
    expect(
      history.filter((event) =>
        matchesRule({
          event,
          rule: { ...RULE, events: allSuccesses },
          timeZone: PARIS,
        }),
      ),
    ).toEqual([history[0], history[3], history[5], history[6], history[7]]);
    expect(
      history.filter((event) =>
        matchesRule({
          event,
          rule: { ...RULE, events: allFailures },
          timeZone: PARIS,
        }),
      ),
    ).toEqual([history[1], history[2], history[4], history[9]]);
  });
});

it("reports the fields normally present on each selectable kind", () => {
  expect(fieldsAvailableFor("deployment_success")).toEqual([
    "project",
    "application",
    "environment",
    "serviceType",
    "time",
  ]);
  expect(fieldsAvailableFor("deployment_failure")).toContain("errorText");
  expect(fieldsAvailableFor("database_backup_success")).toContain(
    "databaseType",
  );
  expect(fieldsAvailableFor("volume_backup_failure")).toContain("volume");
  expect(fieldsAvailableFor("volume_backup_success")).not.toContain(
    "backupSize",
  );
  expect(fieldsAvailableFor("dokploy_backup_failure")).toContain("backupSize");
  expect(fieldsAvailableFor("docker_cleanup")).toEqual(["server", "time"]);
  expect(fieldsAvailableFor("dokploy_restart")).toEqual(["time"]);
});
