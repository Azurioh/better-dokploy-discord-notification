import { z } from "zod";
import type { RuleRepository } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";

const inputSchema = z.object({ destinationId: z.int().positive().nullable() });

/** Configures the fallback for messages that match no active rule. */
export class SetDefaultDestination {
  constructor(private readonly repository: RuleRepository) {}

  /** Selects or clears the fallback destination. */
  execute(input: { destinationId: number | null }): void {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new RuleError("rule_invalid");
    }
    this.repository.setDefaultDestination(parsed.data.destinationId);
  }
}
