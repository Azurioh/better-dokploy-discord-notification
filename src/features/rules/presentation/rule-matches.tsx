import type { RuleMessage } from "@/features/rules/application/ports";
import { EVENT_LABELS } from "@/shared/domain/event-labels";
import { formatLocalTime } from "@/shared/domain/local-time";
import type { Rule } from "@/shared/domain/rule";

type Props = {
  matches: RuleMessage[];
  total: number;
  timeZone: string;
  events: Rule["events"];
};

const SITUATIONS = [
  "back_to_normal",
  "repeated_failures",
  "late_backup",
] as const;

function countLabel(params: { count: number; total: number }) {
  const { count, total } = params;
  if (total === 0) {
    return "Aucun message Dokploy reçu pour le moment.";
  }
  if (total === 1) {
    return count
      ? "Le dernier message correspond."
      : "Le dernier message ne correspond pas.";
  }
  if (count === 0) {
    return `Aucun des ${total} derniers messages ne correspond.`;
  }
  return `${count} des ${total} derniers messages ${count === 1 ? "correspond." : "correspondent."}`;
}

/** Lists the recent Dokploy messages matching the draft's real event criteria. */
export function RuleMatches({ matches, total, timeZone, events }: Props) {
  return (
    <section className="grid min-w-0 gap-f13 rounded-f13 border border-line bg-surface p-f13 md:p-f21">
      <div className="grid gap-f3">
        <h2 className="text-[18px]/[26px] font-semibold">
          Ce que la règle aurait retenu
        </h2>
        <p role="status" className="text-[15px]/[23px] text-muted">
          {countLabel({ count: matches.length, total })}
        </p>
      </div>
      {matches.length > 0 && (
        <ul className="grid divide-y divide-line border-t border-line">
          {matches.map(({ id, event }) => (
            <li
              key={id}
              className="flex min-w-0 items-start justify-between gap-f13 py-f8 text-[15px]/[23px]"
            >
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold">{EVENT_LABELS[event.kind]}</p>
                <p className="text-muted">
                  {[event.project, event.application, event.environmentName]
                    .filter(Boolean)
                    .join(" / ")}
                </p>
              </div>
              <time
                className="shrink-0 text-muted"
                dateTime={event.receivedAt.toISOString()}
              >
                {formatLocalTime({ date: event.receivedAt, timeZone })}
              </time>
            </li>
          ))}
        </ul>
      )}
      {SITUATIONS.some((event) => events.includes(event)) && (
        <p className="text-[15px]/[23px] text-muted">
          Les situations repérées par le relais ne sont pas comptées ici.
        </p>
      )}
    </section>
  );
}
