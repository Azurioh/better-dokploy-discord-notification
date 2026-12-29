import { expect, it } from "vitest";
import type { RuleTestTransport } from "@/features/rules/application/ports";
import { SendRuleTest } from "@/features/rules/application/send-rule-test.use-case";
import { draftPreview, newRuleDraft } from "@/features/rules/domain/rule-draft";
import { InMemoryRuleRepository } from "@/features/rules/infrastructure/in-memory-rule.repository";
import type { DiscordMessage } from "@/shared/discord/discord-message";

class InMemoryTestTransport implements RuleTestTransport {
  readonly sent = new Map<number, DiscordMessage>();

  async send({ id, message }: Parameters<RuleTestTransport["send"]>[0]) {
    this.sent.set(id, message);
    return id === 1
      ? { status: "sent" as const }
      : { status: "failed" as const, code: "webhook_refused" as const };
  }
}

it("sends the displayed sample to each unique destination with ping permissions emptied", async () => {
  const repository = new InMemoryRuleRepository();
  repository.destinations.add(1).add(2);
  repository.people.add(1);
  const transport = new InMemoryTestTransport();
  const useCase = new SendRuleTest({
    reader: repository,
    transport,
    toDate: (timestamp) => new Date(timestamp),
    timeZone: "UTC",
  });
  const draft = {
    ...newRuleDraft([]),
    destinationIds: ["1", "2", "1", "3"],
    personIds: ["1"],
    mentionHere: true,
    mentionEveryone: true,
    contentTemplate: "{projet}",
  };
  const now = new Date(0);
  const example = draftPreview({
    draft,
    samples: [],
    people: repository.listPeople(),
    now,
    timeZone: "UTC",
  });
  const event = { ...example.event, project: "Real project" };
  repository.history.push(
    { id: 1, event },
    {
      id: 2,
      event: { ...event, project: "Newer project", receivedAt: new Date(1) },
    },
  );
  expect(
    await useCase.execute({ rule: draft, messageId: 1, timestamp: 0 }),
  ).toEqual([
    { id: 1, name: "destination-1", outcome: { status: "sent" } },
    {
      id: 2,
      name: "destination-2",
      outcome: { status: "failed", code: "webhook_refused" },
    },
    {
      id: 3,
      name: null,
      outcome: { status: "failed", code: "destination_not_found" },
    },
  ]);
  const preview = draftPreview({
    draft,
    samples: [{ id: 1, event }],
    people: repository.listPeople(),
    now,
    timeZone: "UTC",
  });
  const expected = {
    ...preview.message,
    allowed_mentions: { users: [], roles: [], parse: [] },
  };
  expect(transport.sent.get(1)).toEqual(expected);
  expect(transport.sent.get(2)).toEqual(expected);
  expect(expected.content).toBe("<@1> @here @everyone Real project");
  expect(repository.history).toHaveLength(2);
});
