import type { ReactNode } from "react";
import type {
  DiscordMentionName,
  DiscordMessage,
} from "@/shared/discord/discord-message";

type Props = {
  message: DiscordMessage;
  people: readonly DiscordMentionName[];
  time: string | null;
  labelUnknownMentions?: boolean;
};
const TOKEN =
  /\\([^\n])|\[([^\]\n]+)\]\(([^\s()]+)\)|<@(&?)([0-9]{1,20})>|@(everyone|here)\b/g;
const FENCE = "```\n";
const FAILURE = 0xed4245;
const SUCCESS = 0x57f287;

function renderText(params: {
  text: string;
  people: readonly DiscordMentionName[];
  labelUnknownMentions: boolean;
}): ReactNode[] {
  const { text, people, labelUnknownMentions } = params;
  const nodes: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [token, literal, label, href, role, id, global] = match;
    const start = match.index;
    nodes.push(text.slice(end, start));
    end = start + token.length;
    if (literal !== undefined) {
      nodes.push(literal);
    } else if (label !== undefined) {
      const url = URL.parse(href);
      nodes.push(
        url?.protocol === "http:" || url?.protocol === "https:" ? (
          <a key={start} href={url.href} className="text-link underline">
            {label}
          </a>
        ) : (
          token
        ),
      );
    } else {
      const person = people.find(
        (item) =>
          item.discordId === id && item.kind === (role ? "role" : "user"),
      );
      const fallback = role ? "rôle inconnu" : "personne inconnue";
      const name =
        global ?? person?.name ?? (labelUnknownMentions ? fallback : null);
      nodes.push(
        name ? (
          <span
            key={start}
            className="rounded-f3 bg-mention px-f3 font-semibold text-mention-ink"
          >
            @{name}
          </span>
        ) : (
          token
        ),
      );
    }
  }
  nodes.push(text.slice(end));
  return nodes;
}

function borderColor(color: number) {
  if (color === FAILURE) {
    return "border-discord-danger";
  }
  if (color === SUCCESS) {
    return "border-success";
  }
  return "border-brand";
}

/** Displays a Discord payload using plain text and HTTP(S) links. */
export function DiscordMessageView({
  message,
  people,
  time,
  labelUnknownMentions = false,
}: Props) {
  return (
    <div className="flex min-w-0 items-start gap-f8 rounded-f8 bg-discord-surface p-f13 text-[14px]/[20px] text-discord-text">
      <span
        aria-hidden="true"
        className="grid size-[34px] md:size-[40px] shrink-0 place-items-center rounded-full bg-brand font-semibold text-on-brand"
      >
        D
      </span>
      <div className="grid min-w-0 flex-1 gap-f5 wrap-anywhere">
        <div className="flex flex-wrap items-center gap-f5">
          <strong className="text-[15px]/[23px] text-discord-strong">
            {message.username}
          </strong>
          <span className="rounded-f3 bg-brand px-f3 text-[10px]/[16px] font-semibold text-on-brand">
            APP
          </span>
          {time && (
            <small className="text-discord-muted first-letter:uppercase">
              {time}
            </small>
          )}
        </div>
        {message.content && (
          <p className="whitespace-pre-wrap">
            {renderText({
              text: message.content,
              people,
              labelUnknownMentions,
            })}
          </p>
        )}
        {message.embeds.map(({ title, color, description, fields }, index) => (
          <section
            key={`${index}-${color}`}
            className={`grid min-w-0 gap-f8 rounded-f5 border-l-[3px] bg-discord-embed p-f13 ${borderColor(color)}`}
          >
            <h3 className="font-semibold text-discord-strong">
              {renderText({ text: title, people, labelUnknownMentions })}
            </h3>
            {description &&
              (description.startsWith(FENCE) && description.endsWith("```") ? (
                <pre className="overflow-x-auto rounded-f5 bg-discord-code p-f8 whitespace-pre-wrap">
                  <code>{description.slice(FENCE.length, -4)}</code>
                </pre>
              ) : (
                <p className="whitespace-pre-wrap">
                  {renderText({
                    text: description,
                    people,
                    labelUnknownMentions,
                  })}
                </p>
              ))}
            {fields && (
              <dl className="grid min-w-0 grid-cols-2 gap-f13">
                {fields.map(({ name, value, inline }) => (
                  <div
                    key={name}
                    className={inline ? "min-w-0" : "col-span-full min-w-0"}
                  >
                    <dt className="font-semibold text-discord-strong">
                      {renderText({ text: name, people, labelUnknownMentions })}
                    </dt>
                    <dd>
                      {renderText({
                        text: value,
                        people,
                        labelUnknownMentions,
                      })}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
