// biome-ignore-all lint/a11y/noRedundantRoles: CSS grid needs explicit table roles on mobile.
import { Link } from "@tanstack/react-router";
import type {
  ActivityEntry,
  ActivityEvent,
} from "@/features/activity/application/ports";
import type { DeliverySummary } from "@/features/activity/domain/delivery-summary";
import { FailureBanner } from "@/features/activity/presentation/failure-banner";
import { SendingPausedBanner } from "@/features/activity/presentation/sending-paused-banner";
import type { useActivity } from "@/features/activity/presentation/use-activity";
import { EVENT_LABELS } from "@/shared/domain/event-labels";
import { RESTORE_ABANDONED } from "@/shared/domain/restore-abandoned";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { formatTime } from "@/shared/ui/format-time";
import { PageHeader } from "@/shared/ui/page-header";
import { Skeleton } from "@/shared/ui/skeleton";

const OPTION =
  "inline-flex min-h-[44px] items-center justify-center rounded-f8 border border-line px-f21 py-f8 text-[15px]/[20px] font-medium aria-[current=page]:bg-selected";
const CELL = "md:px-f21 md:py-f13";
const HEADING = `${CELL} text-left text-[14px]/[21px] font-medium text-muted`;

/** Returns the display label of a persisted event. */
export function activityEventLabel(kind: string) {
  if (kind === RESTORE_ABANDONED) {
    return "Message non traité";
  }
  return (
    Object.entries(EVENT_LABELS).find(([key]) => key === kind)?.[1] ??
    EVENT_LABELS.unknown
  );
}

/** Displays the normalized project and application with the server fallback. */
export function applicationLabel({ project, application }: ActivityEvent) {
  return [project, application].filter(Boolean).join(" / ") || "Serveur";
}

function resultLabel(summary: DeliverySummary) {
  switch (summary.kind) {
    case "sent":
      return {
        label: `${summary.channels} ${summary.channels === 1 ? "salon" : "salons"}`,
        style: "text-success",
      };
    case "failed":
      return {
        label: `${summary.sent} ${summary.sent > 1 ? "envois" : "envoi"} sur ${summary.total}`,
        style: "text-danger",
      };
    case "pending":
      return { label: "En attente", style: "text-link" };
    case "test":
      return { label: "Test", style: "text-muted" };
    case "unmatched":
      return { label: "Aucune règle", style: "text-muted" };
  }
}

function ActivityRow({
  entry,
  now,
  timeZone,
}: {
  entry: ActivityEntry;
  now: number;
  timeZone: string;
}) {
  const result =
    entry.kind === RESTORE_ABANDONED
      ? { label: "Abandonné", style: "text-muted" }
      : resultLabel(entry.result);
  return (
    <tr
      role="row"
      className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-f13 gap-y-f3 rounded-f13 border border-line bg-surface p-f13 wrap-anywhere md:table-row md:rounded-none md:border-0 md:border-t md:p-0"
    >
      <td role="cell" className={CELL}>
        <Link
          to="/messages/$messageId"
          params={{ messageId: String(entry.id) }}
          className="font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-link"
        >
          {activityEventLabel(entry.kind)}
        </Link>
      </td>
      <td
        role="cell"
        className={`col-span-full row-start-2 text-muted md:text-ink ${CELL}`}
      >
        <bdi>{applicationLabel(entry)}</bdi>
        {entry.environment && (
          <bdi className="md:hidden">, {entry.environment}</bdi>
        )}
      </td>
      <td role="cell" className={`hidden text-muted md:table-cell ${CELL}`}>
        <bdi>{entry.environment}</bdi>
      </td>
      <td
        role="cell"
        className="col-start-2 row-start-1 text-[14px]/[23px] whitespace-nowrap text-muted md:px-f8 md:py-f13"
      >
        <time>
          {formatTime({
            timestamp: entry.receivedAt,
            now,
            timeZone,
            compact: true,
          })}
        </time>
      </td>
      <td role="cell" className={`col-span-full row-start-3 ${CELL}`}>
        <span className={`inline-flex items-center gap-f8 ${result.style}`}>
          <span
            aria-hidden="true"
            className="size-f8 shrink-0 rounded-full bg-current"
          />
          {result.label}
        </span>
      </td>
    </tr>
  );
}

function ActivityTable({
  entries,
  now,
  timeZone,
}: {
  entries: ActivityEntry[];
  now: number;
  timeZone: string;
}) {
  return (
    <div className="md:overflow-clip md:rounded-f13 md:border md:border-line md:bg-surface">
      <table
        role="table"
        aria-label="Messages reçus"
        className="block w-full text-[15px]/[23px] md:table md:table-fixed"
      >
        <thead role="rowgroup" className="hidden md:table-header-group">
          <tr role="row">
            <th
              role="columnheader"
              scope="col"
              className={`w-[30%] ${HEADING}`}
            >
              Événement
            </th>
            <th
              role="columnheader"
              scope="col"
              className={`w-[24%] ${HEADING}`}
            >
              Application
            </th>
            <th
              role="columnheader"
              scope="col"
              className={`w-[16%] ${HEADING}`}
            >
              Environnement
            </th>
            <th
              role="columnheader"
              scope="col"
              className={`w-[max(13%,8.5rem)] ${HEADING} md:px-f8`}
            >
              Reçu
            </th>
            <th
              role="columnheader"
              scope="col"
              className={`w-[17%] ${HEADING}`}
            >
              Envoi
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="grid gap-f8 md:table-row-group">
          {entries.map((entry) => (
            <ActivityRow
              key={entry.id}
              entry={entry}
              now={now}
              timeZone={timeZone}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Displays received messages, their delivery results, and filters. */
export function ActivityPage({
  model,
  failuresOnly,
}: {
  model: ReturnType<typeof useActivity>;
  failuresOnly: boolean;
}) {
  const page = model.data?.pages[0];
  const entries = model.data?.pages.flatMap(({ entries }) => entries) ?? [];
  return (
    <>
      <div className="grid min-w-0 gap-f5">
        <PageHeader title="Activité" />
        <p className="max-w-[640px] text-[15px]/[23px] text-muted">
          Les messages reçus de Dokploy et les salons Discord où ils sont
          partis.
        </p>
      </div>
      {page?.sendingPaused && <SendingPausedBanner />}
      {page && (
        <FailureBanner failures={page.failures} timeZone={page.timeZone} />
      )}
      <section aria-label="Historique" className="grid min-w-0 gap-f13">
        <div className="flex flex-wrap gap-f8">
          <Link
            to="/"
            search={{}}
            activeOptions={{ exact: true }}
            className={OPTION}
          >
            Tous
          </Link>
          <Link
            to="/"
            search={{ filtre: "echecs" }}
            activeOptions={{ exact: true }}
            className={OPTION}
          >
            Échecs
          </Link>
        </div>
        {model.isPending && <Skeleton label="Chargement des messages…" />}
        {model.isError && (
          <div className="grid justify-items-start gap-f8">
            <p role="alert" className="text-danger">
              Impossible de charger l’activité.
            </p>
            <Button variant="secondary" onClick={() => void model.refetch()}>
              Réessayer
            </Button>
          </div>
        )}
        {model.isSuccess && entries.length === 0 && (
          <EmptyState
            message={
              failuresOnly
                ? "Aucun envoi n’a échoué."
                : "Aucun message reçu pour l’instant."
            }
            action={
              failuresOnly ? (
                <Link
                  to="/"
                  search={{}}
                  className="inline-flex min-h-[44px] items-center text-link"
                >
                  Voir tous les messages
                </Link>
              ) : (
                <Link
                  to="/reglages"
                  className="inline-flex min-h-[44px] items-center text-link"
                >
                  Ouvrir les réglages
                </Link>
              )
            }
          />
        )}
        {page && entries.length > 0 && (
          <ActivityTable
            entries={entries}
            now={page.now}
            timeZone={page.timeZone}
          />
        )}
        {model.hasNextPage && (
          <div>
            <Button
              variant="secondary"
              disabled={model.isFetchingNextPage}
              onClick={() => void model.fetchNextPage()}
            >
              {model.isFetchingNextPage ? "Chargement…" : "Voir plus"}
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
