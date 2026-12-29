import { z } from "zod";
import type { RuleRepository } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import { ruleSchema } from "@/shared/domain/rule";
import type { Clock } from "@/shared/providers/clock";

const inputSchema = z.object({
  id: z.int().positive().optional(),
  rule: ruleSchema,
});
const ID = /^[1-9][0-9]*$/;

function validId(id: string): boolean {
  return ID.test(id) && Number.isSafeInteger(Number(id));
}

/** Validates and stores a rule with its complete destination and mention lists. */
export class SaveRule {
  constructor(
    private readonly dependencies: { repository: RuleRepository; clock: Clock },
  ) {}

  /** Saves the rule and returns its identifier. */
  execute(input: unknown): number {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new RuleError("rule_invalid");
    }
    const { id, rule } = parsed.data;
    const destinationIds = [...new Set(rule.destinationIds)];
    const personIds = [...new Set(rule.personIds)];
    if (!destinationIds.every(validId) || !personIds.every(validId)) {
      throw new RuleError("rule_invalid");
    }
    return this.dependencies.repository.save({
      id,
      rule: { ...rule, destinationIds, personIds },
      now: this.dependencies.clock.now(),
    });
  }
}
