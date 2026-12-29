import { eq, inArray } from "drizzle-orm";
import type { RuleRepository } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import type { RelayDatabase } from "@/shared/db/database.server";
import {
  destinations,
  people,
  relayState,
  ruleDestinations,
  rulePeople,
  rules,
} from "@/shared/db/schema.server";
import { buildMentions } from "@/shared/discord/build-mentions";
import { InternalError } from "@/shared/errors/relay-error";

const IMMEDIATE = { behavior: "immediate" } as const;
const RELAY_ID = 1;

/** Persists rule edits and their association lists atomically. */
export class DrizzleRuleRepository implements RuleRepository {
  constructor(private readonly db: RelayDatabase["db"]) {}

  /** Inserts or updates a rule and replaces its configuration links. */
  save(input: Parameters<RuleRepository["save"]>[0]): number {
    const { id, now, rule } = input;
    const { destinationIds, personIds, events, conditions, ...fields } = rule;
    const destinationKeys = destinationIds.map(Number);
    const personKeys = personIds.map(Number);

    return this.db.transaction((tx) => {
      if (
        tx
          .select({ id: destinations.id })
          .from(destinations)
          .where(inArray(destinations.id, destinationKeys))
          .all().length !== destinationKeys.length
      ) {
        throw new RuleError("rule_destination_not_found");
      }
      const selectedPeople = personKeys.length
        ? tx
            .select({
              id: people.id,
              kind: people.kind,
              discordId: people.discordId,
            })
            .from(people)
            .where(inArray(people.id, personKeys))
            .all()
        : [];
      if (selectedPeople.length !== personKeys.length) {
        throw new RuleError("rule_person_not_found");
      }
      if (
        !buildMentions({
          rule,
          people: selectedPeople.map((person) => ({
            ...person,
            id: String(person.id),
          })),
        })
      ) {
        throw new RuleError("rule_mentions_over_limit");
      }
      const values = {
        ...fields,
        events: JSON.stringify(events),
        conditions: JSON.stringify(conditions),
        updatedAt: now,
      };
      let ruleId: number;
      if (id === undefined) {
        ruleId = tx
          .insert(rules)
          .values({ ...values, createdAt: now })
          .returning({ id: rules.id })
          .get().id;
      } else {
        const updated = tx
          .update(rules)
          .set(values)
          .where(eq(rules.id, id))
          .run();
        if (!updated.changes) {
          throw new RuleError("rule_not_found");
        }
        ruleId = id;
        tx.delete(ruleDestinations)
          .where(eq(ruleDestinations.ruleId, ruleId))
          .run();
        tx.delete(rulePeople).where(eq(rulePeople.ruleId, ruleId)).run();
      }
      tx.insert(ruleDestinations)
        .values(
          destinationKeys.map((destinationId) => ({ ruleId, destinationId })),
        )
        .run();
      if (personKeys.length) {
        tx.insert(rulePeople)
          .values(personKeys.map((personId) => ({ ruleId, personId })))
          .run();
      }
      return ruleId;
    }, IMMEDIATE);
  }

  /** Deletes the rule and its links while SQLite retains the delivery history. */
  delete(id: number): void {
    if (!this.db.delete(rules).where(eq(rules.id, id)).run().changes) {
      throw new RuleError("rule_not_found");
    }
  }

  /** Changes the active flag without rewriting the rule's other fields. */
  setActive(input: Parameters<RuleRepository["setActive"]>[0]): void {
    const { id, active, now } = input;
    if (
      !this.db
        .update(rules)
        .set({ active, updatedAt: now })
        .where(eq(rules.id, id))
        .run().changes
    ) {
      throw new RuleError("rule_not_found");
    }
  }

  /** Checks and sets the fallback within the same write transaction. */
  setDefaultDestination(destinationId: number | null): void {
    this.db.transaction((tx) => {
      if (
        destinationId !== null &&
        !tx
          .select({ id: destinations.id })
          .from(destinations)
          .where(eq(destinations.id, destinationId))
          .get()
      ) {
        throw new RuleError("rule_destination_not_found");
      }
      if (
        !tx
          .update(relayState)
          .set({ defaultDestinationId: destinationId })
          .where(eq(relayState.id, RELAY_ID))
          .run().changes
      ) {
        throw new InternalError();
      }
    }, IMMEDIATE);
  }
}
