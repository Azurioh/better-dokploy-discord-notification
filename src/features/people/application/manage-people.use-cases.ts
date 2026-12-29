import type { PersonRepository } from "@/features/people/application/ports";
import {
  type PersonFields,
  personIdInput,
  personInput,
  updatePersonInput,
} from "@/features/people/domain/person";
import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";
import type { Clock } from "@/shared/providers/clock";

/** Lists people and roles with their rule counts. */
export class ListPeople {
  constructor(private readonly repository: PersonRepository) {}

  /** Returns the owner's editable people and roles. */
  execute() {
    return this.repository.list().map((person) => ({
      ...person,
      name: scrubWebhookAddresses(person.name),
    }));
  }
}

/** Adds a person or role after normalization and uniqueness checks. */
export class AddPerson {
  constructor(
    private readonly dependencies: {
      repository: PersonRepository;
      clock: Clock;
    },
  ) {}

  /** Validates and inserts a person or role. */
  execute(fields: PersonFields): void {
    this.dependencies.repository.add({
      ...personInput.parse(fields),
      createdAt: this.dependencies.clock.now(),
    });
  }
}

/** Updates a person or role and keeps its rule references. */
export class UpdatePerson {
  constructor(private readonly repository: PersonRepository) {}

  /** Validates and saves the owner's changes. */
  execute(fields: PersonFields & { id: number }): void {
    this.repository.update(updatePersonInput.parse(fields));
  }
}

/** Deletes a person or role when no rule uses it. */
export class DeletePerson {
  constructor(private readonly repository: PersonRepository) {}

  /** Removes the selected entry after checking its references. */
  execute(input: { id: number }): void {
    this.repository.delete(personIdInput.parse(input).id);
  }
}
