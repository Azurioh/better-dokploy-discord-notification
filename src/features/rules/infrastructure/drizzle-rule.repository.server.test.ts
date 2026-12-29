import { expect, it } from "vitest";
import { DrizzleRuleRepository } from "@/features/rules/infrastructure/drizzle-rule.repository.server";
import {
  deliveries,
  destinations,
  messages,
  people,
  ruleDestinations,
  rulePeople,
  rules,
} from "@/shared/db/schema.server";
import type { Rule } from "@/shared/domain/rule";
import { withTestDatabase } from "@/shared/testing/test-database.server";

it("replaces both sets of rule links atomically and preserves delivery history on delete", async () => {
  await withTestDatabase(({ db }) => {
    db.insert(destinations)
      .values({
        id: 1,
        name: "Deploy",
        webhookId: "100000000000000001",
        tokenEncrypted: "sealed",
        webhookName: "Deploy",
        createdAt: 0,
      })
      .run();
    db.insert(people)
      .values({
        id: 1,
        name: "Owner",
        kind: "user",
        discordId: "100000000000000002",
        createdAt: 0,
      })
      .run();
    const rule: Rule = {
      name: "Deploy",
      active: true,
      events: ["deployment_success"],
      conditions: [],
      destinationIds: ["1"],
      personIds: ["1"],
      mentionHere: false,
      mentionEveryone: false,
      contentTemplate: "",
      titleTemplate: "",
      keepDetails: true,
    };
    const repository = new DrizzleRuleRepository(db);
    const id = repository.save({ rule, now: 0 });
    expect(() =>
      repository.save({
        id,
        rule: { ...rule, name: "Changed", personIds: ["2"] },
        now: 1,
      }),
    ).toThrow(expect.objectContaining({ code: "rule_person_not_found" }));
    expect(db.select().from(rules).get()?.name).toBe("Deploy");
    expect(db.select().from(rulePeople).all()).toEqual([
      { personId: 1, ruleId: id },
    ]);
    repository.save({ id, rule: { ...rule, personIds: [] }, now: 1 });
    expect(db.select().from(rulePeople).all()).toEqual([]);
    expect(db.select().from(ruleDestinations).all()).toEqual([
      { destinationId: 1, ruleId: id },
    ]);
    repository.setActive({ id, active: false, now: 2 });
    expect(db.select().from(rules).get()).toMatchObject({
      active: false,
      updatedAt: 2,
    });
    const message = db
      .insert(messages)
      .values({ origin: "dokploy", receivedAt: 0 })
      .returning()
      .get();
    db.insert(deliveries)
      .values({
        messageId: message.id,
        ruleId: id,
        ruleKey: String(id),
        ruleName: "Deploy",
        destinationId: 1,
        destinationName: "Deploy",
        destinationWebhookId: "100000000000000001",
        destinationThreadId: "",
        payload: "{}",
        status: "pending",
        createdAt: 0,
      })
      .run();
    repository.delete(id);
    expect(db.select().from(deliveries).get()).toMatchObject({
      ruleId: null,
      ruleName: "Deploy",
      payload: "{}",
    });
  });
});

it("refuses a selection of people that cannot all be mentioned in Discord", async () => {
  await withTestDatabase(({ db }) => {
    db.insert(destinations)
      .values({
        id: 1,
        name: "Notifications",
        webhookId: "100000000000000001",
        tokenEncrypted: "sealed",
        webhookName: "Notifications",
        createdAt: 0,
      })
      .run();
    const selected = Array.from({ length: 88 }, (_, index) => ({
      id: index + 1,
      name: `Person ${index + 1}`,
      kind: "user" as const,
      discordId: String(1000000000000000000n + BigInt(index)),
      createdAt: 0,
    }));
    db.insert(people).values(selected).run();
    const rule: Rule = {
      name: "Notifications",
      active: true,
      events: ["deployment_success"],
      conditions: [],
      destinationIds: ["1"],
      personIds: selected.map(({ id }) => String(id)),
      mentionHere: false,
      mentionEveryone: false,
      contentTemplate: "",
      titleTemplate: "",
      keepDetails: true,
    };
    const repository = new DrizzleRuleRepository(db);
    expect(() => repository.save({ rule, now: 0 })).toThrow(
      expect.objectContaining({ code: "rule_mentions_over_limit" }),
    );
    expect(
      repository.save({
        rule: { ...rule, personIds: rule.personIds.slice(0, -1) },
        now: 0,
      }),
    ).toBe(1);
    expect(db.select().from(rulePeople).all()).toHaveLength(87);
  });
});
