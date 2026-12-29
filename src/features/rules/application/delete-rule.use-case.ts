import { z } from "zod";
import type { RuleRepository } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";

const inputSchema = z.object({ id: z.int().positive() });

/** Deletes a rule while keeping payloads that were already queued. */
export class DeleteRule {
  constructor(private readonly repository: RuleRepository) {}

  /** Deletes the selected rule. */
  execute(input: { id: number }): void {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new RuleError("rule_invalid");
    }
    this.repository.delete(parsed.data.id);
  }
}
