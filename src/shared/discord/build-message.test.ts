import { assert, describe, expect, it } from "vitest";
import {
  buildDefaultMessage,
  buildMessage,
} from "@/shared/discord/build-message";
import type {
  DiscordMessage,
  DiscordPerson,
} from "@/shared/discord/discord-message";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import type { Rule } from "@/shared/domain/rule";
import { eventFixture } from "@/shared/testing/event-builder";

const PARIS = "Europe/Paris";
const FENCE = "\x60\x60\x60";
const RULE: Rule = {
  name: "Deploy alerts",
  events: ["deployment_failure"],
  conditions: [],
  destinationIds: ["dest"],
  personIds: [],
  mentionHere: false,
  mentionEveryone: false,
  contentTemplate: "",
  titleTemplate: "",
  keepDetails: true,
  active: true,
};
const EVENT = eventFixture({
  kind: "deployment_failure",
  outcome: "failure",
  project: "boutique",
  application: "site",
  environmentName: "Production",
  errorText: " \n\nERR_PNPM_OUTDATED_LOCKFILE\nnpm exit 1",
  buildLink: "http://127.0.0.1:3000/project/test?service=abc",
});
const PERSON: DiscordPerson = { id: "p", discordId: "1", kind: "user" };
const ROLE: DiscordPerson = { id: "r", discordId: "2", kind: "role" };

function build(params: {
  event?: RelayEvent;
  rule?: Partial<Rule>;
  people?: readonly DiscordPerson[];
}): DiscordMessage {
  const message = buildMessage({
    event: params.event ?? EVENT,
    rule: { ...RULE, ...params.rule },
    people: params.people ?? [],
    timeZone: PARIS,
  });
  assert(message);
  return message;
}

function expectWithinLimits(message: DiscordMessage) {
  expect(message.content.length).toBeLessThanOrEqual(2000);
  expect(message.content).not.toMatch(/\p{Surrogate}/u);
  for (const embed of message.embeds) {
    const fields = embed.fields ?? [];
    const description = embed.description ?? "";
    expect(embed.title.length).toBeLessThanOrEqual(256);
    expect(embed.title).not.toMatch(/\p{Surrogate}/u);
    expect(description.length).toBeLessThanOrEqual(4096);
    expect(description).not.toMatch(/\p{Surrogate}/u);
    expect(fields.length).toBeLessThanOrEqual(25);
    let total = embed.title.length + description.length;
    for (const field of fields) {
      expect(field.name.length).toBeLessThanOrEqual(256);
      expect(field.value.length).toBeLessThanOrEqual(1024);
      expect(field.value).not.toMatch(/\p{Surrogate}/u);
      total += field.name.length + field.value.length;
    }
    expect(total).toBeLessThanOrEqual(6000);
  }
}

describe("buildMessage", () => {
  it("uses explicit mentions and renders templates and ordered details", () => {
    const message = build({
      rule: {
        personIds: ["p", "r", "p", "missing", "bad"],
        mentionHere: true,
        mentionEveryone: true,
        contentTemplate:
          "{projet}/{application} {environnement} {heure} {erreur} {inconnu}",
        titleTemplate: "Échec : {projet} / {application}",
      },
      people: [
        PERSON,
        ROLE,
        { ...PERSON, id: "bad", discordId: "1> @everyone" },
      ],
    });
    expect(message).toEqual({
      username: "Dokploy",
      content:
        "<@1> <@&2> @here @everyone boutique/site Production 14:32 ERR\\_PNPM\\_OUTDATED\\_LOCKFILE {inconnu}",
      allowed_mentions: { users: ["1"], roles: ["2"], parse: ["everyone"] },
      embeds: [
        {
          title: "Échec : boutique / site",
          color: 0xed4245,
          description: [FENCE, EVENT.errorText, FENCE].join("\n"),
          fields: [
            { name: "Projet", value: "boutique", inline: true },
            { name: "Application", value: "site", inline: true },
            { name: "Environnement", value: "Production", inline: true },
            { name: "Heure", value: "14:32", inline: true },
            {
              name: "Lien",
              value:
                "[Ouvrir dans Dokploy](http://127.0.0.1:3000/project/test?service=abc)",
              inline: false,
            },
          ],
        },
      ],
    });
  });

  it("substitutes once and leaves unknown variables written literally", () => {
    const message = build({
      event: {
        ...EVENT,
        project: "{application}",
        application: "{projet}",
        environmentName: null,
      },
      rule: {
        contentTemplate:
          "{projet} {application} ({environnement}) {inconnu} {constructor}",
        titleTemplate: "{environnement}",
        keepDetails: false,
      },
    });
    expect(message.content).toBe(
      "{application} {projet} () {inconnu} {constructor}",
    );
    expect(message.embeds).toEqual([
      { title: "Déploiement échoué", color: 0xed4245 },
    ]);
    expect(message.allowed_mentions).toEqual({
      users: [],
      roles: [],
      parse: [],
    });
  });

  it("uses the situation label when only the situation was selected", () => {
    const event = eventFixture({
      ...EVENT,
      kind: "deployment_success",
      outcome: "success",
      situations: ["back_to_normal"],
    });
    const rule: Partial<Rule> = {
      events: ["back_to_normal"],
      titleTemplate: "{événement}",
      contentTemplate: "{événement}",
    };
    const message = build({ event, rule });
    expect(message.content).toBe("Retour à la normale");
    expect(message.embeds[0]).toMatchObject({
      title: "Retour à la normale",
      color: 0x57f287,
    });
    expect(
      build({
        event,
        rule: { ...rule, events: ["deployment_success", "back_to_normal"] },
      }).content,
    ).toBe("Déploiement réussi");
  });

  it("includes other relevant details and colors late events red", () => {
    const event = eventFixture({
      kind: "late_backup",
      databaseName: "app_db",
      volume: "data",
      backupSizeBytes: 1024,
      server: "main",
    });
    const embed = build({ event }).embeds[0];
    expect(embed.color).toBe(0xed4245);
    expect(embed.fields?.slice(1)).toEqual([
      { name: "Base", value: "app\\_db", inline: true },
      { name: "Volume", value: "data", inline: true },
      { name: "Taille", value: "1 Ko", inline: true },
      { name: "Serveur", value: "main", inline: true },
    ]);
    expect(build({ event: eventFixture() }).embeds[0].color).toBe(0x5865f2);
  });

  it("makes hostile text inert in templates, interpolations, detail fields, errors and links", () => {
    const hostile = [
      "@everyone @here <@1> <@&1> <#1>",
      FENCE,
      "[click](javascript:bad)",
    ].join(" ");
    const event = eventFixture({
      ...EVENT,
      project: hostile,
      application: hostile,
      environmentName: hostile,
      databaseName: hostile,
      volume: hostile,
      server: hostile,
      errorText: hostile,
      detailMessage: hostile,
      receivedAt: EVENT.receivedAt,
      buildLink: "https://dokploy.example.com/@everyone?q=(@here)<@&1>",
    });
    const message = build({
      event,
      rule: {
        mentionHere: true,
        personIds: ["p", "r"],
        titleTemplate: `${hostile} {projet} {erreur}`,
        contentTemplate: `${hostile} {projet} {application} {environnement} {erreur}`,
      },
      people: [PERSON, { ...ROLE, discordId: "1" }],
    });
    const prefix = "<@1> <@&1> @here ";
    expect(message.content.startsWith(prefix)).toBe(true);
    expect(message.allowed_mentions).toEqual({
      users: ["1"],
      roles: ["1"],
      parse: ["everyone"],
    });
    const embed = message.embeds[0];
    const description = embed.description ?? "";
    expect(description.match(new RegExp(FENCE, "g"))).toHaveLength(2);
    const externalText = [
      message.content.slice(prefix.length),
      embed.title,
      description,
      ...(embed.fields ?? []).map((field) => field.value),
    ].join("\n");
    expect(externalText).not.toMatch(/@everyone|@here|<[@#]/i);
    expect(embed.fields?.at(-1)?.value).toContain("%28%40here%29");
    expect(embed.fields?.[0]?.value).toContain("\\[click\\]");
  });

  it("does not render a link with an unsafe scheme or break the Markdown link destination", () => {
    const unsafe = build({
      event: { ...EVENT, buildLink: "javascript:alert(1)" },
    });
    expect(
      unsafe.embeds[0].fields?.some((field) => field.name === "Lien"),
    ).toBe(false);
    const safe = build({
      event: { ...EVENT, buildLink: "https://dokploy.example.com/(abc)" },
    });
    expect(safe.embeds[0].fields?.at(-1)?.value).toBe(
      "[Ouvrir dans Dokploy](https://dokploy.example.com/%28abc%29)",
    );
    expect(safe.embeds[0]).not.toHaveProperty("url");
  });

  it("preserves maximum-length content, title and field values", () => {
    const event = {
      ...EVENT,
      project: "p".repeat(2000),
      application: "a".repeat(256),
      environmentName: "e".repeat(1024),
    };
    const message = build({
      event,
      rule: { contentTemplate: "{projet}", titleTemplate: "{application}" },
    });
    expect(message.content).toBe(event.project);
    expect(message.embeds[0].title).toBe(event.application);
    expect(
      message.embeds[0].fields?.find((field) => field.name === "Environnement")
        ?.value,
    ).toBe(event.environmentName);
    expectWithinLimits(message);
  });

  it("respects total embed size, retains the error tail and keeps graphemes intact", () => {
    const long = "👩‍💻".repeat(2000);
    const event: RelayEvent = {
      ...EVENT,
      project: long,
      application: long,
      environmentName: long,
      databaseName: long,
      volume: long,
      server: long,
      backupSizeBytes: 123,
      errorText: `DROP THIS START\n${long}KEEP THIS END`,
    };
    const message = build({
      event,
      rule: { contentTemplate: "{projet}", titleTemplate: "{application}" },
    });
    expectWithinLimits(message);
    const [embed] = message.embeds;
    expect(message.content).toMatch(/^(?:👩‍💻)+…$/u);
    expect(embed.title).toMatch(/^(?:👩‍💻)+…$/u);
    expect(embed.fields?.[0]?.value).toMatch(/^(?:👩‍💻)+…$/u);
    expect(embed.description).not.toContain("DROP THIS START");
    expect(embed.description).toMatch(
      new RegExp("…" + "(?:👩‍💻)+KEEP THIS END", "u"),
    );
    expect(embed.fields?.at(-1)?.name).toBe("Lien");
  });

  it("caps the error variable at 200 characters on the first useful line", () => {
    const errorText = `\n \t\n${"x".repeat(201)}\nlast line`;
    const message = build({
      event: { ...EVENT, errorText },
      rule: { contentTemplate: "{erreur}" },
    });
    expect(message.content).toBe(`${"x".repeat(199)}…`);
  });

  it("reserves complete mention tokens and keeps the Discord allowlists in sync", () => {
    const people: DiscordPerson[] = Array.from({ length: 84 }, (_, index) => {
      const id = String(index);
      return {
        id,
        discordId: String(1_000_000_000_000_000_000n + BigInt(index)),
        kind: index < 42 ? "user" : "role",
      };
    });
    const message = build({
      people,
      event: { ...EVENT, application: "x".repeat(4000) },
      rule: {
        personIds: people.map((person) => person.id),
        mentionHere: true,
        contentTemplate: "{application}",
      },
    });
    expectWithinLimits(message);
    const expectedUsers = people.slice(0, 42).map(({ discordId }) => discordId);
    const expectedRoles = people.slice(42).map(({ discordId }) => discordId);
    expect(message.content).toContain(" @here");
    expect(message.content.match(/<@[0-9]+>/g) ?? []).toEqual(
      expectedUsers.map((id) => `<@${id}>`),
    );
    expect(message.content.match(/<@&[0-9]+>/g) ?? []).toEqual(
      expectedRoles.map((id) => `<@&${id}>`),
    );
    expect(message.allowed_mentions).toEqual({
      users: expectedUsers,
      roles: expectedRoles,
      parse: ["everyone"],
    });
  });

  it("preserves all 87 recipients when limited to 2,000 characters", () => {
    const expectedUsers = Array.from({ length: 87 }, (_, index) =>
      String(1_000_000_000_000_000_000n + BigInt(index)),
    );
    const people = expectedUsers.map((discordId) => ({
      id: discordId,
      discordId,
      kind: "user" as const,
    }));
    const message = build({
      people,
      rule: { personIds: expectedUsers },
    });
    expect(message.content).toHaveLength(2000);
    expect(message.content.match(/<@[0-9]+>/g)).toEqual(
      expectedUsers.map((id) => `<@${id}>`),
    );
    expect(message.allowed_mentions).toEqual({
      users: expectedUsers,
      roles: [],
      parse: [],
    });
  });

  it("handles overlong URLs with a bounded safe field value", () => {
    const message = build({
      event: {
        ...EVENT,
        buildLink: `https://dokploy.example.com/${"q".repeat(2000)}`,
      },
    });
    expectWithinLimits(message);
    expect(message.embeds[0].fields?.at(-1)?.value).toMatch(/…$/);
  });
});

it("builds a detailed default notification with the French title and no mentions", () => {
  const message = buildDefaultMessage({
    event: { ...EVENT, project: "shop @everyone", application: "app_*" },
    timeZone: PARIS,
  });
  expect(message.embeds[0]).toMatchObject({
    title: "Déploiement échoué : shop @\u200beveryone / app\\_\\*",
    color: 0xed4245,
  });
  expect(message.embeds[0].fields?.length).toBeGreaterThan(0);
  expect(message.content).toBe("");
  expect(message.allowed_mentions).toEqual({ users: [], roles: [], parse: [] });
  expect(
    buildDefaultMessage({ event: eventFixture(), timeZone: PARIS }).embeds[0]
      .title,
  ).toBe("Message non reconnu");
});

it("masks Discord and intake credentials before rendering either error excerpt", () => {
  const discord =
    "https://discord.com/api/v10/webhooks/100000000000000001/fake-discord-for-tests";
  const intake =
    "https://relay.example/api/webhooks/dokploy/fake-intake-for-tests";
  const event = {
    ...EVENT,
    project: discord,
    buildLink: intake,
    errorText: `first ${discord.replace("webhooks", "web\nhooks")}\n${"x".repeat(1550)}\nlast ${encodeURIComponent(intake)}`,
  };
  const compiled = build({
    event,
    rule: { contentTemplate: "{erreur}", titleTemplate: "{projet}" },
  });
  const fallback = buildDefaultMessage({ event, timeZone: PARIS });
  for (const payload of [compiled, fallback]) {
    expect(JSON.stringify(payload)).not.toMatch(
      /fake-(?:discord|intake)-for-tests/,
    );
    expect(payload.embeds[0].description).toContain("last ••••••••");
    expect(payload.embeds[0].fields?.some(({ name }) => name === "Lien")).toBe(
      false,
    );
  }
  expect(compiled.content).toBe("first ••••••••");
});

it("keeps timeout and process termination lines after a masked webhook", () => {
  const errorText = [
    "https://discord.com/api/v10/webhooks/100000000000000001/fake-discord-for-tests",
    "ETIMEDOUT",
    "Killed",
    "Check the connection and try again.",
  ].join("\n");
  const payload = buildDefaultMessage({
    event: { ...EVENT, errorText },
    timeZone: PARIS,
  });
  expect(payload.embeds[0].description).toBe(
    "```\n••••••••\nETIMEDOUT\nKilled\nCheck the connection and try again.\n```",
  );
});
