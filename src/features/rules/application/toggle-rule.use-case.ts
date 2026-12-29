import { z } from "zod";
import type { RuleRepository } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import type { Clock } from "@/shared/providers/clock";

const inputSchema = z.object({ id: z.int().positive(), active: z.boolean() });

/** Sets whether a stored rule participates in future routing. */
export class ToggleRule {
  constructor(
    private readonly dependencies: { repository: RuleRepository; clock: Clock },
  ) {}

  /** Updates the active flag and its timestamp. */
  execute(input: { id: number; active: boolean }): void {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new RuleError("rule_invalid");
    }
    this.dependencies.repository.setActive({
      ...parsed.data,
      now: this.dependencies.clock.now(),
    });
  }
}
