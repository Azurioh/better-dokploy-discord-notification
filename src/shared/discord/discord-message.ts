/** Discord embed field sent by the relay. */
export type DiscordField = { name: string; value: string; inline: boolean };

/** Discord embed sent by the relay. */
export type DiscordEmbed = {
  title: string;
  color: number;
  description?: string;
  fields?: DiscordField[];
};

/** Webhook payload with explicit mention permissions. */
export type DiscordMessage = {
  username: string;
  content: string;
  embeds: DiscordEmbed[];
  allowed_mentions: { users: string[]; roles: string[]; parse: "everyone"[] };
};

/** A saved user or role the rule can mention. */
export type DiscordPerson = {
  id: string;
  discordId: string;
  kind: "user" | "role";
};

/** Display name keyed by the Discord ID and kind of a mention. */
export type DiscordMentionName = Pick<DiscordPerson, "kind" | "discordId"> & {
  name: string;
};
