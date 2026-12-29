import { expect, it } from "vitest";
import { DrizzlePersonRepository } from "@/features/people/infrastructure/drizzle-person.repository.server";
import { rulePeople, rules } from "@/shared/db/schema.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";

const ENTRY = {
  name: "Camille",
  kind: "user",
  discordId: "00000000000000000001",
} as const;

it("keeps full identifiers, preserves rule references on edits, and protects used entries", async () => {
  await withTestDatabase(async ({ db }) => {
    const repository = new DrizzlePersonRepository(db);
    repository.add({ ...ENTRY, createdAt: 1 });
    const [person] = repository.list();
    expect(person).toEqual({ ...ENTRY, id: 1, ruleCount: 0 });
    const rule = db
      .insert(rules)
      .values({
        name: "Production",
        active: true,
        events: "[]",
        conditions: "[]",
        mentionHere: false,
        mentionEveryone: false,
        contentTemplate: "",
        titleTemplate: "",
        keepDetails: true,
        createdAt: 1,
        updatedAt: 1,
      })
      .returning({ id: rules.id })
      .get();
    db.insert(rulePeople).values({ ruleId: rule.id, personId: 1 }).run();
    repository.update({ ...ENTRY, id: 1, name: "Noé" });
    expect(repository.list()).toEqual([
      { ...ENTRY, name: "Noé", id: 1, ruleCount: 1 },
    ]);
    expect(() => repository.delete(1)).toThrow(
      expect.objectContaining({
        code: "person_in_use",
        context: { rules: "Production" },
      }),
    );
    db.delete(rulePeople).run();
    repository.delete(1);
    expect(repository.list()).toEqual([]);
  });
});

it("reports conflicts without changing the existing records", async () => {
  await withTestDatabase(async ({ db }) => {
    const repository = new DrizzlePersonRepository(db);
    repository.add({ ...ENTRY, createdAt: 1 });
    expect(() =>
      repository.add({ ...ENTRY, name: "Noé", createdAt: 2 }),
    ).toThrow(expect.objectContaining({ code: "person_id_taken" }));
    expect(() =>
      repository.add({ ...ENTRY, kind: "role", createdAt: 2 }),
    ).toThrow(expect.objectContaining({ code: "person_name_taken" }));
    repository.add({ ...ENTRY, kind: "role", name: "Équipe", createdAt: 2 });
    expect(() =>
      repository.update({ ...ENTRY, id: 2, name: "Équipe" }),
    ).toThrow(expect.objectContaining({ code: "person_id_taken" }));
    expect(repository.list()).toHaveLength(2);
  });
});
