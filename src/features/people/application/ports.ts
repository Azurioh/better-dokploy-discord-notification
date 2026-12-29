import type { Person, PersonFields } from "@/features/people/domain/person";

/** Stores people and roles along with their rule references. */
export interface PersonRepository {
  list(): Person[];
  add(fields: PersonFields & { createdAt: number }): void;
  update(fields: PersonFields & { id: number }): void;
  delete(id: number): void;
}
