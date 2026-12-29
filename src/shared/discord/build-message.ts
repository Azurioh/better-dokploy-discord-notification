import {
  buildMentions,
  DISCORD_CONTENT_LIMIT,
} from "@/shared/discord/build-mentions";
import type {
  DiscordEmbed,
  DiscordField,
  DiscordMessage,
  DiscordPerson,
} from "@/shared/discord/discord-message";
import {
  escapeMarkdown,
  neutralizeCode,
  neutralizeText,
} from "@/shared/discord/neutralize-text";
import { publicRelayEvent } from "@/shared/discord/public-relay-event";
import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";
import { formatBackupSize } from "@/shared/domain/backup-size";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import { EVENT_LABELS } from "@/shared/domain/event-labels";
import { formatLocalTime } from "@/shared/domain/local-time";
import { findSelectedEvent } from "@/shared/domain/match-rule";
import type { Rule } from "@/shared/domain/rule";

const TITLE_LIMIT = 256;
const DESCRIPTION_LIMIT = 4096;
const FIELD_NAME_LIMIT = 256;
const FIELD_VALUE_LIMIT = 1024;
const FIELD_COUNT_LIMIT = 25;
const EMBED_TOTAL_LIMIT = 6000;
const ERROR_SNIPPET_LIMIT = 200;
const ERROR_TAIL_LIMIT = 1500;
const ELLIPSIS = "…";
const FENCE = "\x60\x60\x60";
const SUCCESS_COLOR = 0x57f287;
const FAILURE_COLOR = 0xed4245;
const DEFAULT_COLOR = 0x5865f2;
const TEMPLATE_VARIABLE = /\{([^{}]+)\}/g;
const UNSAFE_LINK_CHARACTERS = /[()<>]|@(?=everyone|here)/gi;
const GRAPHEMES = new Intl.Segmenter("fr", { granularity: "grapheme" });

type AllowedMentions = DiscordMessage["allowed_mentions"];
type MentionBlock = { text: string; allowed: AllowedMentions };
type DetailField = { name: string; value: string | null };

function head(params: { text: string; length: number }): string {
  const { text, length } = params;
  if (length <= 0) {
    return "";
  }
  const boundary = GRAPHEMES.segment(text).containing(length)?.index ?? length;
  return text.slice(0, boundary);
}

function limitText(params: { text: string; max: number }): string {
  const { text, max } = params;
  if (max <= 0) {
    return "";
  }
  if (text.length <= max) {
    return text;
  }
  return head({ text, length: max - ELLIPSIS.length }) + ELLIPSIS;
}

function tailStart(params: { text: string; limit: number }): number {
  const { text, limit } = params;
  const start = Math.max(0, text.length - limit);
  const segment = GRAPHEMES.segment(text).containing(start);
  return segment && segment.index < start
    ? segment.index + segment.segment.length
    : start;
}

function firstErrorLine(error: string | null): string {
  if (!error) {
    return "";
  }
  const first = error.search(/\S/);
  if (first === -1) {
    return "";
  }
  const nextLine = error.indexOf("\n", first);
  const carriageReturn = error.indexOf("\r", first);
  const end = Math.min(
    nextLine === -1 ? error.length : nextLine,
    carriageReturn === -1 ? error.length : carriageReturn,
  );
  const line = error.slice(first, end).trimEnd();
  return limitText({ text: line, max: ERROR_SNIPPET_LIMIT });
}

function errorDescription(error: string | null): string | undefined {
  if (!error?.trim()) {
    return undefined;
  }
  const start = tailStart({ text: error, limit: ERROR_TAIL_LIMIT });
  const safe = neutralizeCode(error.slice(start));
  const maximum = Math.min(
    ERROR_TAIL_LIMIT,
    DESCRIPTION_LIMIT - (FENCE.length + 1) * 2,
  );
  if (start === 0 && safe.length <= maximum) {
    return [FENCE, safe, FENCE].join("\n");
  }
  const safeStart = tailStart({ text: safe, limit: maximum - ELLIPSIS.length });
  return [FENCE, ELLIPSIS + safe.slice(safeStart), FENCE].join("\n");
}

function renderTemplate(params: {
  template: string;
  variables: ReadonlyMap<string, string>;
  max: number;
}): string {
  const { variables, max } = params;
  const template = scrubWebhookAddresses(params.template);
  if (max <= 0) {
    return "";
  }
  let output = "";
  let position = 0;
  for (const match of template.matchAll(TEMPLATE_VARIABLE)) {
    const index = match.index ?? position;
    const value = variables.get(match[1]);
    output += template.slice(position, index);
    output +=
      value === undefined
        ? match[0]
        : escapeMarkdown(limitText({ text: value, max: max + 2 }));
    position = index + match[0].length;
  }
  const rendered = neutralizeText(
    scrubWebhookAddresses((output + template.slice(position)).trim()),
  );
  return limitText({ text: rendered, max });
}

function noMentions(): MentionBlock {
  return { text: "", allowed: { users: [], roles: [], parse: [] } };
}

function linkField(link: string | null): string | null {
  if (!link) {
    return null;
  }
  const url = URL.parse(link);
  if (url?.protocol !== "http:" && url?.protocol !== "https:") {
    return null;
  }
  const destination = url.href.replace(
    UNSAFE_LINK_CHARACTERS,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const markdown = `[Ouvrir dans Dokploy](${destination})`;
  if (markdown.length <= FIELD_VALUE_LIMIT) {
    return markdown;
  }
  return limitText({
    text: neutralizeText(escapeMarkdown(url.href)),
    max: FIELD_VALUE_LIMIT,
  });
}

function detailFields(params: {
  event: RelayEvent;
  time: string | null;
  budget: number;
}): DiscordField[] {
  const { event, time } = params;
  const candidates: DetailField[] = [
    { name: "Projet", value: event.project },
    { name: "Application", value: event.application },
    { name: "Environnement", value: event.environmentName },
    { name: "Heure", value: time },
    { name: "Base", value: event.databaseName ?? event.databaseType },
    { name: "Volume", value: event.volume },
    {
      name: "Taille",
      value:
        event.backupSizeBytes === null
          ? null
          : formatBackupSize(event.backupSizeBytes),
    },
    { name: "Serveur", value: event.server },
  ];
  const fields: DiscordField[] = [];
  const linkName = "Lien";
  const link = linkField(event.buildLink);
  const hasLink =
    link !== null && linkName.length + link.length <= params.budget;
  const fieldLimit = FIELD_COUNT_LIMIT - (hasLink ? 1 : 0);
  let remaining = params.budget - (hasLink ? linkName.length + link.length : 0);
  for (const candidate of candidates) {
    if (
      !candidate.value?.trim() ||
      remaining <= candidate.name.length ||
      fields.length >= fieldLimit
    ) {
      continue;
    }
    const name = limitText({ text: candidate.name, max: FIELD_NAME_LIMIT });
    const text = limitText({
      text: candidate.value.trim(),
      max: FIELD_VALUE_LIMIT + 2,
    });
    const safe = neutralizeText(escapeMarkdown(text));
    const value = limitText({
      text: safe,
      max: Math.min(FIELD_VALUE_LIMIT, remaining - name.length),
    });
    fields.push({ name, value, inline: true });
    remaining -= name.length + value.length;
  }
  if (hasLink) {
    fields.push({ name: linkName, value: link, inline: false });
  }
  return fields;
}

function buildEmbed(params: {
  event: RelayEvent;
  title: string;
  time: string | null;
  keepDetails: boolean;
}): DiscordEmbed {
  const { event, title, time, keepDetails } = params;
  let color = DEFAULT_COLOR;
  if (event.outcome === "failure" || event.kind === "late_backup") {
    color = FAILURE_COLOR;
  } else if (event.outcome === "success") {
    color = SUCCESS_COLOR;
  }
  const embed = { title, color };
  if (!keepDetails) {
    return embed;
  }
  const description = errorDescription(event.errorText);
  const budget = EMBED_TOTAL_LIMIT - title.length - (description?.length ?? 0);
  const fields = detailFields({ event, time, budget });
  return {
    ...embed,
    ...(description ? { description } : {}),
    ...(fields.length ? { fields } : {}),
  };
}

/**
 * Builds a safe Discord payload with the rule's mentions and templates.
 * @param params Event, validated rule, saved mentions and IANA time zone.
 * @returns A Discord webhook payload, or null if the whole mention selection cannot fit.
 */
export function buildMessage(params: {
  event: RelayEvent;
  rule: Rule;
  people: readonly DiscordPerson[];
  timeZone: string;
}): DiscordMessage | null {
  const { rule, people, timeZone } = params;
  const event = publicRelayEvent(params.event);
  const label =
    EVENT_LABELS[
      findSelectedEvent({ event, events: rule.events }) ?? event.kind
    ];
  const time = formatLocalTime({ date: event.receivedAt, timeZone });
  const variables = new Map([
    ["projet", event.project ?? ""],
    ["application", event.application ?? ""],
    ["environnement", event.environmentName ?? ""],
    ["événement", label],
    ["erreur", firstErrorLine(event.errorText)],
    ["heure", time ?? ""],
  ]);
  const mentions = buildMentions({ rule, people });
  if (!mentions) {
    return null;
  }
  const max =
    DISCORD_CONTENT_LIMIT - mentions.text.length - (mentions.text ? 1 : 0);
  const text = renderTemplate({
    template: rule.contentTemplate,
    variables,
    max,
  });
  const title =
    renderTemplate({
      template: rule.titleTemplate,
      variables,
      max: TITLE_LIMIT,
    }) || label;
  return {
    username: "Dokploy",
    content: [mentions.text, text].filter(Boolean).join(" "),
    embeds: [buildEmbed({ event, title, time, keepDetails: rule.keepDetails })],
    allowed_mentions: mentions.allowed,
  };
}

/**
 * Builds a detailed Discord payload for the default destination.
 * @param params Event and IANA time zone.
 * @returns A payload with the event title and no mentions.
 */
export function buildDefaultMessage(params: {
  event: RelayEvent;
  timeZone: string;
}): DiscordMessage {
  const { timeZone } = params;
  const event = publicRelayEvent(params.event);
  const label = EVENT_LABELS[event.kind];
  const names = [event.project, event.application].filter(Boolean).join(" / ");
  const escaped = neutralizeText(
    escapeMarkdown(limitText({ text: names, max: TITLE_LIMIT + 2 })),
  );
  const title = limitText({
    text: escaped ? `${label} : ${escaped}` : label,
    max: TITLE_LIMIT,
  });
  return {
    username: "Dokploy",
    content: "",
    embeds: [
      buildEmbed({
        event,
        title,
        time: formatLocalTime({ date: event.receivedAt, timeZone }),
        keepDetails: true,
      }),
    ],
    allowed_mentions: noMentions().allowed,
  };
}
