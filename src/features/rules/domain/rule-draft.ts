import { buildMessage } from "@/shared/discord/build-message";
import type { DiscordPerson } from "@/shared/discord/discord-message";
import { parseBackupSize } from "@/shared/domain/backup-size";
import {
  eventOutcome,
  type RelayEvent,
  type Situation,
} from "@/shared/domain/dokploy-event";
import { parseTimeRange } from "@/shared/domain/local-time";
import { findSelectedEvent, matchesRule } from "@/shared/domain/match-rule";
import {
  conditionSchema,
  type Rule,
  type RuleCondition,
  ruleSchema,
} from "@/shared/domain/rule";

type Field = RuleCondition["field"];
type Operator = RuleCondition["operator"];

/** A condition being edited, with its input represented as text. */
export type ConditionDraft = {
  field: Field;
  operator: Operator;
  value: string;
};

/** Form values including conditions that may be incomplete while typing. */
export type RuleDraft = Omit<Rule, "conditions"> & {
  conditions: ConditionDraft[];
};

const EQUALITY = ["is", "is_not"] as const;
const CONTAINMENT = ["contains", "not_contains"] as const;
const DEFAULT_KIND = "deployment_failure";
const SITUATION_SAMPLES = {
  back_to_normal: "deployment_success",
  repeated_failures: "deployment_failure",
  late_backup: "late_backup",
} as const;

/** Operators accepted by the shared contract for each edit control. */
export const OPERATORS = {
  project: EQUALITY,
  environment: EQUALITY,
  serviceType: EQUALITY,
  databaseType: EQUALITY,
  application: CONTAINMENT,
  server: CONTAINMENT,
  volume: CONTAINMENT,
  errorText: CONTAINMENT,
  backupSize: ["above", "below"],
  time: ["between", "outside"],
} satisfies Record<Field, readonly Operator[]>;

/** Creates a blank editor with the common deployment failure defaults. */
export function newRuleDraft(destinationIds: string[]): RuleDraft {
  return {
    name: "",
    events: [DEFAULT_KIND],
    conditions: [],
    destinationIds: destinationIds.length === 1 ? [...destinationIds] : [],
    personIds: [],
    mentionHere: false,
    mentionEveryone: false,
    contentTemplate: "",
    titleTemplate: "",
    keepDetails: true,
    active: true,
  };
}

/** Converts a saved rule to editable text without rounding its thresholds. */
export function toRuleDraft(rule: Rule): RuleDraft {
  return {
    ...rule,
    conditions: rule.conditions.map((condition) => {
      const { field, operator, value } = condition;
      if (field === "time") {
        return { field, operator, value: `${value.from} - ${value.to}` };
      }
      if (field === "backupSize") {
        return { field, operator, value: `${value} o` };
      }
      return { field, operator, value };
    }),
  };
}

/** Resets the comparison and input after choosing a new criterion. */
export function newCondition(field: Field): ConditionDraft {
  return { field, operator: OPERATORS[field][0], value: "" };
}

function conditionValue(condition: ConditionDraft): unknown {
  if (condition.field === "backupSize") {
    return parseBackupSize(condition.value);
  }
  if (condition.field === "time") {
    return parseTimeRange(condition.value);
  }
  return condition.value;
}

function readCondition(condition: ConditionDraft) {
  return conditionSchema.safeParse({
    ...condition,
    value: conditionValue(condition),
  });
}

/** Returns the field-specific message for a condition that cannot be saved. */
export function conditionError(condition: ConditionDraft): string | undefined {
  if (readCondition(condition).success) {
    return undefined;
  }
  if (condition.field === "backupSize") {
    return "Saisis une taille, par exemple 500 Mo.";
  }
  if (condition.field === "time") {
    return "Saisis une plage horaire, par exemple 22:00 - 06:00.";
  }
  return "Choisis ou saisis une valeur.";
}

/** Validates a draft with the same rule schema used by the server. */
export function parseRuleDraft(draft: RuleDraft) {
  return ruleSchema.safeParse({
    ...draft,
    conditions: draft.conditions.map((condition) => ({
      ...condition,
      value: conditionValue(condition),
    })),
  });
}

function exampleEvent(params: {
  chosen: Rule["events"][number];
  now: Date;
}): RelayEvent {
  const { chosen, now } = params;
  let kind: RelayEvent["kind"];
  let situations: Situation[] = [];
  if (
    chosen === "back_to_normal" ||
    chosen === "repeated_failures" ||
    chosen === "late_backup"
  ) {
    kind = SITUATION_SAMPLES[chosen];
    situations = [chosen];
  } else {
    kind = chosen;
  }
  const deployment = kind.startsWith("deployment_");
  const database = kind.startsWith("database_");
  const volume = kind.startsWith("volume_");
  const instance = kind.startsWith("dokploy_backup_");
  const service = deployment || database || volume;
  const outcome = eventOutcome(kind);
  return {
    kind,
    situations,
    receivedAt: now,
    outcome,
    project: service ? "boutique" : null,
    application: service ? "site" : null,
    environmentId: null,
    environmentName: deployment ? "Production" : null,
    serviceId: null,
    serviceType: deployment || volume ? "application" : null,
    databaseType: database ? "postgres" : null,
    databaseName: database ? "boutique" : null,
    volume: volume ? "données" : null,
    backupSizeBytes: instance ? 524288000 : null,
    server: kind === "docker_cleanup" ? "Production" : null,
    errorText: outcome === "failure" ? "ERR_PNPM_OUTDATED_LOCKFILE" : null,
    buildLink: deployment ? "https://dokploy.example.test" : null,
    detailMessage: null,
  };
}

/** Chooses the latest real example for the selected events, or a fictional example. */
export function previewEvent(params: {
  rule: Pick<Rule, "events">;
  samples: readonly { event: RelayEvent }[];
  now: Date;
}): RelayEvent {
  const { rule, samples, now } = params;
  return (
    samples.find(({ event }) =>
      findSelectedEvent({ event, events: rule.events }),
    )?.event ?? exampleEvent({ chosen: rule.events[0] ?? DEFAULT_KIND, now })
  );
}

/** Renders the real delivery payload as the owner edits a draft. */
export function draftPreview(params: {
  draft: RuleDraft;
  samples: readonly { id: number; event: RelayEvent }[];
  now: Date;
  people: readonly DiscordPerson[];
  timeZone: string;
}) {
  const { draft, samples, now, people, timeZone } = params;
  const event = previewEvent({ rule: draft, samples, now });
  const rule = {
    ...draft,
    conditions: [],
    personIds: [...draft.personIds].sort((a, b) => Number(a) - Number(b)),
  };
  const messageId = samples.find((sample) => sample.event === event)?.id;
  return {
    event,
    messageId,
    message: buildMessage({ rule, event, people, timeZone }),
  };
}

/** Applies the shared matcher to real message kinds, independent of activation. */
export function draftMatches<T extends { event: RelayEvent }>(params: {
  draft: RuleDraft;
  messages: readonly T[];
  timeZone: string;
}): T[] {
  const { draft, messages, timeZone } = params;
  const conditions = draft.conditions.map(readCondition);
  const valid = conditions.flatMap((condition) =>
    condition.success ? [condition.data] : [],
  );
  if (valid.length !== conditions.length) {
    return [];
  }
  const rule = { ...draft, conditions: valid, active: true };
  return messages.filter(({ event }) =>
    matchesRule({ rule, event: { ...event, situations: [] }, timeZone }),
  );
}
