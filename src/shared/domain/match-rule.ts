import type {
  EventKind,
  RelayEvent,
  Situation,
} from "@/shared/domain/dokploy-event";
import { formatLocalTime, isWithinTimeRange } from "@/shared/domain/local-time";
import type { Rule, RuleCondition } from "@/shared/domain/rule";

type Field = RuleCondition["field"];
const TIME_ONLY = ["time"] as const;
const DEPLOYMENT = [
  "project",
  "application",
  "environment",
  "serviceType",
  ...TIME_ONLY,
] as const;
const DATABASE = [
  "project",
  "application",
  "databaseType",
  ...TIME_ONLY,
] as const;
const VOLUME = [
  "project",
  "application",
  "volume",
  "serviceType",
  ...TIME_ONLY,
] as const;
const INSTANCE = ["backupSize", ...TIME_ONLY] as const;

const AVAILABLE_FIELDS = {
  deployment_success: DEPLOYMENT,
  deployment_failure: [...DEPLOYMENT, "errorText"],
  database_backup_success: DATABASE,
  database_backup_failure: [...DATABASE, "errorText"],
  volume_backup_success: VOLUME,
  volume_backup_failure: [...VOLUME, "errorText"],
  dokploy_backup_success: INSTANCE,
  dokploy_backup_failure: [...INSTANCE, "errorText"],
  docker_cleanup: ["server", ...TIME_ONLY],
  dokploy_restart: TIME_ONLY,
  server_threshold: ["server", ...TIME_ONLY],
  late_backup: TIME_ONLY,
  test: TIME_ONLY,
  unknown: TIME_ONLY,
} satisfies Record<EventKind, readonly Field[]>;

const DATABASE_ALIASES = new Map([
  ["postgresql", "postgres"],
  ["mongodb", "mongo"],
]);

/**
 * Lists the condition fields normally available from a Dokploy event kind.
 * @param kind Event kind.
 * @returns Fields used by the rule editor's availability warnings.
 */
export function fieldsAvailableFor(kind: EventKind): readonly Field[] {
  return AVAILABLE_FIELDS[kind];
}

/**
 * Finds the selection that applies, preferring the notification kind.
 * @param params Event and the rule's selected events.
 * @returns The selected kind or situation, or null.
 */
export function findSelectedEvent(params: {
  event: RelayEvent;
  events: Rule["events"];
}): EventKind | Situation | null {
  const { event, events } = params;
  if (events.some((kind) => kind === event.kind)) {
    return event.kind;
  }
  return (
    event.situations.find((situation) => events.includes(situation)) ?? null
  );
}

function normalizeEquality(params: { text: string; field: Field }): string {
  const value = params.text.trim().toLowerCase();
  if (params.field === "databaseType") {
    return DATABASE_ALIASES.get(value) ?? value;
  }
  return value;
}

function matchesCondition(params: {
  condition: RuleCondition;
  event: RelayEvent;
  timeZone: string;
}): boolean {
  const { condition, event, timeZone } = params;
  switch (condition.field) {
    case "time": {
      const time = formatLocalTime({ date: event.receivedAt, timeZone });
      if (time === null) {
        return false;
      }
      const inside = isWithinTimeRange({ time, range: condition.value });
      return condition.operator === "between" ? inside : !inside;
    }
    case "backupSize": {
      const bytes = event.backupSizeBytes;
      if (bytes === null) {
        return false;
      }
      return condition.operator === "above"
        ? bytes > condition.value
        : bytes < condition.value;
    }
    case "project":
    case "environment":
    case "serviceType":
    case "databaseType": {
      const field = condition.field;
      const text =
        field === "environment" ? event.environmentName : event[field];
      if (!text?.trim()) {
        return false;
      }
      const equal =
        normalizeEquality({ text, field }) ===
        normalizeEquality({ text: condition.value, field });
      return condition.operator === "is" ? equal : !equal;
    }
    default: {
      const text = event[condition.field];
      if (!text?.trim()) {
        return false;
      }
      const contains = text
        .toLowerCase()
        .includes(condition.value.toLowerCase());
      return condition.operator === "contains" ? contains : !contains;
    }
  }
}

/**
 * Checks the active flag, event selection and every rule condition.
 * @param params Rule, event and IANA time zone for time conditions.
 * @returns Whether the event matches.
 */
export function matchesRule(params: {
  rule: Rule;
  event: RelayEvent;
  timeZone: string;
}): boolean {
  const { rule, event, timeZone } = params;
  return (
    rule.active &&
    findSelectedEvent({ event, events: rule.events }) !== null &&
    rule.conditions.every((condition) =>
      matchesCondition({ condition, event, timeZone }),
    )
  );
}
