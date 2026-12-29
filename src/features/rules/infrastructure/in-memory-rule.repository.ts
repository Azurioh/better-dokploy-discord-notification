import type {
  RuleMessage,
  RuleReader,
  RuleRepository,
} from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import { buildMentions } from "@/shared/discord/build-mentions";
import type { Rule } from "@/shared/domain/rule";

/** Stores rule configuration in memory for use case tests. */
export class InMemoryRuleRepository implements RuleRepository, RuleReader {
  readonly rules = new Map<number, Rule>();
  readonly destinations = new Set<number>();
  readonly people = new Set<number>();
  defaultDestinationId: number | null = null;
  private nextId = 1;
  readonly history: RuleMessage[] = [];

  /** Lists saved rule copies in creation order. */
  listRules() {
    return [...this.rules].map(([id, rule]) => ({
      id,
      rule: structuredClone(rule),
    }));
  }

  /** Finds an isolated copy of a saved rule. */
  findRule(id: number) {
    const rule = this.rules.get(id);
    return rule ? { id, rule: structuredClone(rule) } : null;
  }

  /** Lists named test destinations. */
  listDestinations() {
    return [...this.destinations].map((id) => ({
      id,
      name: `destination-${id}`,
    }));
  }

  /** Lists configured test mentions. */
  listPeople() {
    return [...this.people].map((id) => ({
      id: String(id),
      name: `person-${id}`,
      kind: "user" as const,
      discordId: String(id),
    }));
  }

  /** Reads the current fallback. */
  findDefaultDestination() {
    return this.defaultDestinationId;
  }

  /** Reads the newest ten simulated Dokploy messages. */
  recentMessages() {
    return this.previewMessages().slice(0, 10);
  }

  /** Reads test examples in reverse receipt order. */
  previewMessages() {
    return this.history
      .filter(({ event }) => event.kind !== "test")
      .sort(
        (a, b) =>
          b.event.receivedAt.getTime() - a.event.receivedAt.getTime() ||
          b.id - a.id,
      );
  }

  /** Reads a simulated example by its identifier. */
  findPreviewMessage(id: number) {
    return this.previewMessages().find((message) => message.id === id) ?? null;
  }

  /** Lists the normalized test projects and environments. */
  conditionChoices() {
    return {
      projects: [
        ...new Set(
          this.history.flatMap(({ event }) =>
            event.project ? [event.project] : [],
          ),
        ),
      ],
      environments: [
        ...new Set(
          this.history.flatMap(({ event }) =>
            event.environmentName ? [event.environmentName] : [],
          ),
        ),
      ],
    };
  }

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
    if (!buildMentions({ rule, people: this.listPeople() })) {
      throw new RuleError("rule_mentions_over_limit");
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
