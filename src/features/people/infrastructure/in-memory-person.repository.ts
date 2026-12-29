import type { PersonRepository } from "@/features/people/application/ports";
import { PersonError } from "@/features/people/domain/errors";
import type { Person, PersonFields } from "@/features/people/domain/person";

/** Provides the people port for application tests without SQLite. */
export class InMemoryPersonRepository implements PersonRepository {
  private readonly records = new Map<
    number,
    PersonFields & { createdAt: number }
  >();
  private nextId = 1;
  readonly references = new Map<number, string[]>();

  /** Returns editable summaries with their reference counts. */
  list(): Person[] {
    return Array.from(
      this.records.entries(),
      ([id, { name, kind, discordId }]) => ({
        id,
        name,
        kind,
        discordId,
        ruleCount: this.references.get(id)?.length ?? 0,
      }),
    );
  }

  /** Stores a new person or role. */
  add(fields: PersonFields & { createdAt: number }): void {
    this.checkUniqueness(fields);
    this.records.set(this.nextId++, fields);
  }

  /** Updates an existing person or role. */
  update(fields: PersonFields & { id: number }): void {
    const { id, ...values } = fields;
    this.checkUniqueness(fields);
    const record = this.records.get(id);
    if (!record) {
      throw new PersonError({ code: "person_not_found", status: 404 });
    }
    this.records.set(id, { ...record, ...values });
  }

  /** Removes an entry when there are no references. */
  delete(id: number): void {
    const used = this.references.get(id);
    if (used && used.length > 0) {
      throw new PersonError({
        code: "person_in_use",
        status: 409,
        context: { rules: used.join(", ") },
      });
    }
    if (!this.records.delete(id)) {
      throw new PersonError({ code: "person_not_found", status: 404 });
    }
  }

  private checkUniqueness(fields: PersonFields & { id?: number }): void {
    for (const [id, record] of this.records) {
      if (fields.id === id) {
        continue;
      }
      if (fields.name === record.name) {
        throw new PersonError({ code: "person_name_taken", status: 409 });
      }
      if (
        fields.kind === record.kind &&
        fields.discordId === record.discordId
      ) {
        throw new PersonError({
          code: "person_id_taken",
          status: 409,
          context: { name: record.name },
        });
      }
    }
  }
}
