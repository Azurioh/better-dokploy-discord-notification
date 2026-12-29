import { expect, it } from "vitest";
import {
  AddPerson,
  DeletePerson,
  ListPeople,
  UpdatePerson,
} from "@/features/people/application/manage-people.use-cases";
import type { PersonFields } from "@/features/people/domain/person";
import { InMemoryPersonRepository } from "@/features/people/infrastructure/in-memory-person.repository";

const CAMILLE: PersonFields = {
  name: "Camille",
  kind: "user",
  discordId: "100000000000000001",
};

it("adds and edits entries and lists their rule counts", () => {
  const repository = new InMemoryPersonRepository();
  const add = new AddPerson({ repository, clock: { now: () => 1 } });
  add.execute({ ...CAMILLE, name: "@Camille" });
  const list = new ListPeople(repository);
  expect(list.execute()).toEqual([{ ...CAMILLE, id: 1, ruleCount: 0 }]);
  repository.references.set(1, ["Sauvegardes"]);
  const update = new UpdatePerson(repository);
  const updated = {
    id: 1,
    name: "Équipe",
    kind: "role",
    discordId: "100000000000000002",
  } as const;
  update.execute(updated);
  expect(list.execute()).toEqual([{ ...updated, ruleCount: 1 }]);
  const remove = new DeletePerson(repository);
  expect(() => remove.execute({ id: 1 })).toThrow(
    expect.objectContaining({
      code: "person_in_use",
      context: { rules: "Sauvegardes" },
    }),
  );
  repository.references.delete(1);
  remove.execute({ id: 1 });
  expect(list.execute()).toEqual([]);
});

it("rejects a duplicate name or a duplicate Discord ID for the same kind", () => {
  const repository = new InMemoryPersonRepository();
  const add = new AddPerson({ repository, clock: { now: () => 1 } });
  add.execute(CAMILLE);
  expect(() => add.execute({ ...CAMILLE, kind: "role" })).toThrow(
    expect.objectContaining({ code: "person_name_taken" }),
  );
  expect(() => add.execute({ ...CAMILLE, name: "Cam" })).toThrow(
    expect.objectContaining({ code: "person_id_taken" }),
  );
  add.execute({ ...CAMILLE, kind: "role", name: "Équipe" });
  expect(repository.list()).toHaveLength(2);
});

it("masks a webhook address stored in the visible name of a person", () => {
  const repository = new InMemoryPersonRepository();
  repository.add({
    ...CAMILLE,
    name: "Camille /api/webhooks/dokploy/fake-intake-token",
    createdAt: 1,
  });
  expect(new ListPeople(repository).execute()[0]?.name).toBe(
    "Camille ••••••••",
  );
});
