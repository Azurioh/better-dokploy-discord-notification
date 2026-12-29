import type { RuleRepository } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import type { Rule } from "@/shared/domain/rule";

/** Stores rule configuration in memory for use case tests. */
export class InMemoryRuleRepository implements RuleRepository {
  readonly rules = new Map<number, Rule>();
  readonly destinations = new Set<number>();
  readonly people = new Set<number>();
  defaultDestinationId: number | null = null;
  private nextId = 1;

  /** Checks references and writes the new rule. */
  save(input: Parameters<RuleRepository["save"]>[0]): number {
    const { id, rule } = input;
    if (
      !rule.destinationIds.every((key) => this.destinations.has(Number(key)))
    ) {
      throw new RuleError("rule_destination_not_found");
    }
    if (!rule.personIds.every((key) => this.people.has(Number(key)))) {
      throw new RuleError("rule_person_not_found");
    }
    if (id !== undefined && !this.rules.has(id)) {
      throw new RuleError("rule_not_found");
    }
    const key = id ?? this.nextId++;
    this.rules.set(key, structuredClone(rule));
    return key;
  }

  /** Deletes an existing rule. */
  delete(id: number): void {
    if (!this.rules.delete(id)) {
      throw new RuleError("rule_not_found");
    }
  }

  /** Updates an existing rule's active flag. */
  setActive(input: Parameters<RuleRepository["setActive"]>[0]): void {
    const record = this.rules.get(input.id);
    if (!record) {
      throw new RuleError("rule_not_found");
    }
    this.rules.set(input.id, { ...record, active: input.active });
  }

  /** Selects or clears the default destination. */
  setDefaultDestination(destinationId: number | null): void {
    if (destinationId !== null && !this.destinations.has(destinationId)) {
      throw new RuleError("rule_destination_not_found");
    }
    this.defaultDestinationId = destinationId;
  }
}
