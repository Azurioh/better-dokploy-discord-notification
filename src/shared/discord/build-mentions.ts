import type {
  DiscordMessage,
  DiscordPerson,
} from "@/shared/discord/discord-message";
import type { Rule } from "@/shared/domain/rule";

/** Maximum number of characters in one Discord webhook message. */
export const DISCORD_CONTENT_LIMIT = 2000;
const CONTENT_SEPARATOR_AND_TEXT = 2;
const MENTION_COUNT_LIMIT = 100;
const DISCORD_ID = /^[0-9]{1,20}$/;

type MentionBlock = {
  text: string;
  allowed: DiscordMessage["allowed_mentions"];
};

/** Builds all selected mentions, or returns null when Discord cannot fit them. */
export function buildMentions(params: {
  rule: Pick<
    Rule,
    "personIds" | "mentionHere" | "mentionEveryone" | "contentTemplate"
  >;
  people: readonly DiscordPerson[];
}): MentionBlock | null {
  const { rule, people } = params;
  const globals: string[] = [];
  if (rule.mentionHere) {
    globals.push("@here");
  }
  if (rule.mentionEveryone) {
    globals.push("@everyone");
  }
  const peopleById = new Map(people.map((person) => [person.id, person]));
  const roles = new Set<string>();
  const users = new Set<string>();
  const mentions: string[] = [];
  let length = globals.join(" ").length;
  for (const id of rule.personIds) {
    const person = peopleById.get(id);
    if (!person || !DISCORD_ID.test(person.discordId)) {
      continue;
    }
    const ids = person.kind === "role" ? roles : users;
    if (ids.has(person.discordId)) {
      continue;
    }
    const token =
      person.kind === "role"
        ? `<@&${person.discordId}>`
        : `<@${person.discordId}>`;
    const requiredLength = token.length + (length > 0 ? 1 : 0);
    if (ids.size >= MENTION_COUNT_LIMIT) {
      return null;
    }
    length += requiredLength;
    ids.add(person.discordId);
    mentions.push(token);
  }
  const contentSpace = rule.contentTemplate.trim()
    ? CONTENT_SEPARATOR_AND_TEXT
    : 0;
  if (length + contentSpace > DISCORD_CONTENT_LIMIT) {
    return null;
  }
  return {
    text: [...mentions, ...globals].join(" "),
    allowed: {
      users: [...users],
      roles: [...roles],
      parse: globals.length ? ["everyone"] : [],
    },
  };
}
