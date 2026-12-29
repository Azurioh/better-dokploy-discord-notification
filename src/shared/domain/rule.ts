import { z } from "zod";
import { LOCAL_TIME_PATTERN } from "@/shared/domain/local-time";

/** Notification kinds and situations selectable by rules. */
export const RULE_EVENTS = [
  "deployment_success",
  "deployment_failure",
  "database_backup_success",
  "database_backup_failure",
  "volume_backup_success",
  "volume_backup_failure",
  "dokploy_backup_success",
  "dokploy_backup_failure",
  "docker_cleanup",
  "dokploy_restart",
  "back_to_normal",
  "repeated_failures",
  "late_backup",
] as const;

const equality = {
  operator: z.enum(["is", "is_not"]),
  value: z.string().trim().min(1),
};
const containment = {
  operator: z.enum(["contains", "not_contains"]),
  value: z.string().trim().min(1),
};
const identifier = z.string().trim().min(1);
const time = z.string().regex(LOCAL_TIME_PATTERN);

/** Validates the operators and value accepted by each condition field. */
export const conditionSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("project"), ...equality }),
  z.object({ field: z.literal("environment"), ...equality }),
  z.object({ field: z.literal("serviceType"), ...equality }),
  z.object({ field: z.literal("databaseType"), ...equality }),
  z.object({ field: z.literal("application"), ...containment }),
  z.object({ field: z.literal("server"), ...containment }),
  z.object({ field: z.literal("volume"), ...containment }),
  z.object({ field: z.literal("errorText"), ...containment }),
  z.object({
    field: z.literal("backupSize"),
    operator: z.enum(["above", "below"]),
    value: z.int().nonnegative(),
  }),
  z.object({
    field: z.literal("time"),
    operator: z.enum(["between", "outside"]),
    value: z.object({ from: time, to: time }),
  }),
]);

/** Shared rule contract for persisted rules and the rule editor. */
export const ruleSchema = z.object({
  name: z.string().trim().min(1).max(80),
  events: z.array(z.enum(RULE_EVENTS)).min(1),
  conditions: z.array(conditionSchema).max(10),
  destinationIds: z.array(identifier).min(1),
  personIds: z.array(identifier),
  mentionHere: z.boolean(),
  mentionEveryone: z.boolean(),
  contentTemplate: z.string().max(1500),
  titleTemplate: z.string().max(200),
  keepDetails: z.boolean(),
  active: z.boolean(),
});

/** Validated rule condition. */
export type RuleCondition = z.infer<typeof conditionSchema>;

/** Validated routing rule. */
export type Rule = z.infer<typeof ruleSchema>;
