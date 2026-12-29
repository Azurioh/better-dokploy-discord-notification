import { renderToStaticMarkup } from "react-dom/server";
import { assert, expect, it } from "vitest";
import { routeEvent } from "@/features/relay/application/process-messages.use-case";
import { parseDokployMessage } from "@/features/relay/domain/parse-dokploy-message";
import { InMemoryMessageRepository } from "@/features/relay/infrastructure/in-memory-relay.repositories";
import {
  draftPreview,
  newRuleDraft,
  parseRuleDraft,
} from "@/features/rules/domain/rule-draft";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import { RULE_EVENTS } from "@/shared/domain/rule";
import { DOKPLOY_PAYLOADS } from "@/shared/testing/dokploy-payloads";
import { DiscordMessageView } from "@/shared/ui/discord-message-view";

const NOW = new Date("2026-03-01T04:30:00Z");
const ZONE = "UTC";
const PEOPLE = [
  {
    id: "1",
    name: "Alice",
    kind: "user" as const,
    discordId: "100000000000000002",
  },
];

it("displays the queued payload with decoded plain-text project markup, mentions, code and safe links", () => {
  const draft = {
    ...newRuleDraft(["1"]),
    name: "Deploy",
    contentTemplate: "{projet}",
    personIds: ["1"],
  };
  const sample = draftPreview({
    draft,
    samples: [],
    people: PEOPLE,
    now: NOW,
    timeZone: ZONE,
  }).event;
  const event = { ...sample, project: "<img onerror=alert(1)> **studio**" };
  const { message } = draftPreview({
    draft,
    samples: [{ id: 1, event }],
    people: PEOPLE,
    now: NOW,
    timeZone: ZONE,
  });
  const rule = parseRuleDraft(draft);
  expect(rule.success).toBe(true);
  if (!rule.success) {
    return;
  }
  const repository = new InMemoryMessageRepository(NOW);
  repository.rules.push({
    id: 1,
    rule: rule.data,
    people: PEOPLE,
    destinations: [{ id: 1, name: "Deploy" }],
  });
  expect(
    routeEvent({ event, transaction: repository, timeZone: ZONE })[0]?.payload,
  ).toEqual(message);

  assert(message);
  const html = renderToStaticMarkup(
    <DiscordMessageView message={message} people={PEOPLE} time="04:30" />,
  );
  expect(html).toContain("&lt;img onerror=alert(1)&gt; **studio**");
  expect(html).toContain("@Alice");
  expect(html).toContain("<code>ERR_PNPM_OUTDATED_LOCKFILE</code>");
  expect(html).toContain('href="https://dokploy.example.test/"');
  expect(html).not.toContain("<img");
  expect(html).not.toContain("<strong>studio</strong>");
});

it.each(RULE_EVENTS)(
  "uses the real notification outcome and color for fictional %s previews",
  (chosen) => {
    const sources = {
      back_to_normal: "deployment_success",
      repeated_failures: "deployment_failure",
      late_backup: "database_backup_success",
    } as const;
    const synthetic =
      chosen === "back_to_normal" ||
      chosen === "repeated_failures" ||
      chosen === "late_backup";
    const source = synthetic ? sources[chosen] : chosen;
    const rawBody = JSON.stringify(DOKPLOY_PAYLOADS[source]);
    const parsed = parseDokployMessage({ rawBody, receivedAt: NOW });
    expect(parsed.kind).toBe(source);
    const event: RelayEvent =
      chosen === "late_backup"
        ? { ...parsed, kind: chosen, outcome: null, situations: [chosen] }
        : {
            ...parsed,
            situations:
              chosen === "back_to_normal" || chosen === "repeated_failures"
                ? [chosen]
                : [],
          };
    const draft = { ...newRuleDraft(["1"]), events: [chosen] };
    const params = { draft, people: PEOPLE, now: NOW, timeZone: ZONE };
    const fictional = draftPreview({ ...params, samples: [] });
    const real = draftPreview({ ...params, samples: [{ id: 1, event }] });
    expect(real.messageId).toBe(1);
    expect(fictional.event.outcome).toBe(real.event.outcome);
    assert(fictional.message && real.message);
    expect(fictional.message.embeds[0].color).toBe(
      real.message.embeds[0].color,
    );
  },
);
