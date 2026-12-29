import { and, asc, count, eq } from "drizzle-orm";
import type { PersonRepository } from "@/features/people/application/ports";
import { PersonError } from "@/features/people/domain/errors";
import type { Person, PersonFields } from "@/features/people/domain/person";
import type { RelayDatabase } from "@/shared/db/database.server";
import { people, rulePeople, rules } from "@/shared/db/schema.server";

const IMMEDIATE = { behavior: "immediate" } as const;

function checkUniqueness(params: {
  db: Pick<RelayDatabase["db"], "select">;
  fields: PersonFields & { id?: number };
}): void {
  const { db, fields } = params;
  const named = db
    .select({ id: people.id })
    .from(people)
    .where(eq(people.name, fields.name))
    .get();
  if (named && named.id !== fields.id) {
    throw new PersonError({ code: "person_name_taken", status: 409 });
  }
  const duplicate = db
    .select({ id: people.id, name: people.name })
    .from(people)
    .where(
      and(eq(people.kind, fields.kind), eq(people.discordId, fields.discordId)),
    )
    .get();
  if (duplicate && duplicate.id !== fields.id) {
    throw new PersonError({
      code: "person_id_taken",
      status: 409,
      context: { name: duplicate.name },
    });
  }
}

/** Persists people and roles using the relay's SQLite schema. */
export class DrizzlePersonRepository implements PersonRepository {
  constructor(private readonly db: RelayDatabase["db"]) {}

  /** Returns the owner’s list with counts of referencing rules. */
  list(): Person[] {
    return this.db
      .select({
        id: people.id,
        name: people.name,
        kind: people.kind,
        discordId: people.discordId,
        ruleCount: count(rulePeople.ruleId),
      })
      .from(people)
      .leftJoin(rulePeople, eq(rulePeople.personId, people.id))
      .groupBy(people.id)
      .orderBy(asc(people.id))
      .all();
  }

  /** Inserts a person after checking uniqueness under the write lock. */
  add(fields: PersonFields & { createdAt: number }): void {
    this.db.transaction((tx) => {
      checkUniqueness({ db: tx, fields });
      tx.insert(people).values(fields).run();
    }, IMMEDIATE);
  }

  /** Edits a person without changing its local ID or references. */
  update(fields: PersonFields & { id: number }): void {
    const { id, ...values } = fields;
    this.db.transaction((tx) => {
      checkUniqueness({ db: tx, fields });
      const result = tx
        .update(people)
        .set(values)
        .where(eq(people.id, id))
        .run();
      if (result.changes === 0) {
        throw new PersonError({ code: "person_not_found", status: 404 });
      }
    }, IMMEDIATE);
  }

  /** Deletes an entry if no rule references it. */
  delete(id: number): void {
    this.db.transaction((tx) => {
      const used = tx
        .select({ name: rules.name })
        .from(rulePeople)
        .innerJoin(rules, eq(rulePeople.ruleId, rules.id))
        .where(eq(rulePeople.personId, id))
        .orderBy(asc(rules.id))
        .all();
      if (used.length > 0) {
        throw new PersonError({
          code: "person_in_use",
          status: 409,
          context: { rules: used.map(({ name }) => name).join(", ") },
        });
      }
      const result = tx.delete(people).where(eq(people.id, id)).run();
      if (result.changes === 0) {
        throw new PersonError({ code: "person_not_found", status: 404 });
      }
    }, IMMEDIATE);
  }
}
