import { expect, it } from "vitest";
import { newRuleDraft } from "@/features/rules/domain/rule-draft";
import { DrizzleRuleRepository } from "@/features/rules/infrastructure/drizzle-rule.repository.server";
import { DrizzleRuleReader } from "@/features/rules/infrastructure/drizzle-rule-reader.server";
import { destinations, messages } from "@/shared/db/schema.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";
import { wrappedWebhookAddresses } from "@/shared/testing/wrapped-webhook-addresses";

it("returns public rule links, bounded history and older events for previews", async () => {
  await withTestDatabase(({ db }) => {
    const reader = new DrizzleRuleReader({
      db,
      toDate: (timestamp) => new Date(timestamp),
    });
    const repository = new DrizzleRuleRepository(db);
    db.insert(destinations)
      .values({
        id: 1,
        name: "Deploy",
        webhookId: "100000000000000001",
        tokenEncrypted: "sealed",
        webhookName: "Studio",
        createdAt: 0,
      })
      .run();
    const rule = { ...newRuleDraft(["1"]), name: "Deploy", conditions: [] };
    const id = repository.save({ rule, now: 0 });
    expect(reader.findRule(id)).toEqual({ id, rule });
    expect(reader.listDestinations()).toEqual([{ id: 1, name: "Deploy" }]);
    db.insert(messages)
      .values([
        {
          origin: "dokploy",
          kind: "deployment_failure",
          receivedAt: 0,
          processedAt: 0,
          project: "Studio",
          situations: '["repeated_failures"]',
        },
        ...Array.from({ length: 10 }, (_, index) => ({
          origin: "dokploy" as const,
          kind: "deployment_success",
          receivedAt: index + 1,
          processedAt: index + 1,
          project: "Boutique",
        })),
        { origin: "dokploy", kind: "test", receivedAt: 12, processedAt: 12 },
        {
          origin: "relay",
          kind: "late_backup",
          receivedAt: 13,
          processedAt: 13,
        },
      ])
      .run();
    expect(reader.recentMessages().map(({ event }) => event.kind)).toEqual(
      Array(10).fill("deployment_success"),
    );
    expect(reader.previewMessages().map(({ event }) => event.kind)).toEqual([
      "late_backup",
      "deployment_success",
      "deployment_failure",
    ]);
    expect(reader.conditionChoices()).toEqual({
      projects: ["Boutique", "Studio"],
      environments: [],
    });
  });
});

it("masks addresses when serializing recent messages, samples and choices", async () => {
  await withTestDatabase(({ db }) => {
    const reader = new DrizzleRuleReader({
      db,
      toDate: (timestamp) => new Date(timestamp),
    });
    const address =
      "https://relay.example/api/webhooks/dokploy/fake-masked-intake";
    db.insert(messages)
      .values({
        origin: "dokploy",
        kind: "deployment_failure",
        receivedAt: 0,
        processedAt: 0,
        errorText: address,
        project: address,
        buildLink: address,
        detailMessage: address,
      })
      .run();
    const [sample] = reader.previewMessages();
    expect(sample.event).toMatchObject({
      errorText: "••••••••",
      project: "••••••••",
      buildLink: null,
      detailMessage: "••••••••",
    });
    expect(reader.recentMessages()[0]).toEqual(sample);
    expect(reader.findPreviewMessage(sample.id)).toEqual(sample);
    expect(reader.conditionChoices().projects).toEqual(["••••••••"]);
  });
});

it("masks Discord IDs and tokens wrapped at every split in editor samples", async () => {
  await withTestDatabase(({ db }) => {
    const reader = new DrizzleRuleReader({
      db,
      toDate: (timestamp) => new Date(timestamp),
    });
    const wrapped = wrappedWebhookAddresses();
    const rows = db
      .insert(messages)
      .values(
        wrapped.map((errorText) => ({
          origin: "dokploy" as const,
          kind: "deployment_failure",
          receivedAt: 0,
          processedAt: 1,
          errorText,
        })),
      )
      .returning({ id: messages.id })
      .all();
    for (const [index, { id }] of rows.entries()) {
      expect(
        reader.findPreviewMessage(id)?.event.errorText,
        `Split ${index}`,
      ).toBe("••••••••");
    }
  });
});
