import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { ActivityDetail } from "@/features/activity/application/ports";
import {
  activityEventLabel,
  applicationLabel,
} from "@/features/activity/presentation/activity-page";
import { DeliveryList } from "@/features/activity/presentation/delivery-list";
import { OriginalMessage } from "@/features/activity/presentation/original-message";
import type { useMessageDetail } from "@/features/activity/presentation/use-message-detail";
import { Button } from "@/shared/ui/button";
import { DiscordMessageView } from "@/shared/ui/discord-message-view";
import { formatTime } from "@/shared/ui/format-time";
import { PageHeader } from "@/shared/ui/page-header";
import { Skeleton } from "@/shared/ui/skeleton";

function SentMessage({
  event,
  deliveries,
  original,
  people,
  now,
  timeZone,
}: ActivityDetail & {
  now: number;
  timeZone: string;
}) {
  const [deliveryId, setDeliveryId] = useState<number>();
  const previews = deliveries.filter(({ payload }) => payload !== null);
  const preferred =
    previews.find(({ status }) => status === "sent") ?? previews[0];
  const selected = previews.find(({ id }) => id === deliveryId) ?? preferred;
  const varies = previews.some(
    ({ payload }) =>
      JSON.stringify(payload) !== JSON.stringify(preferred?.payload),
  );
  return (
    <section className="grid min-w-0 flex-[1_1_440px] gap-f13 rounded-f13 border border-line bg-surface p-f13 text-[15px]/[23px] md:p-f21">
      {deliveries.length > 0 && (
        <h2 className="text-[18px]/[26px] font-semibold">Message envoyé</h2>
      )}
      {varies && (
        <label className="grid justify-items-start gap-f5">
          Salon
          <select
            className="min-h-[44px] max-w-full rounded-f8 border border-field-line bg-surface px-f8"
            value={selected?.id}
            onChange={(event) =>
              setDeliveryId(Number(event.currentTarget.value))
            }
          >
            {previews.map(({ id, channel, ruleName }) => (
              <option key={id} value={id}>
                {channel}
                {previews.some(
                  (delivery) =>
                    delivery.id !== id && delivery.channel === channel,
                ) && ` · ${ruleName ?? "Salon par défaut"}`}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected?.payload && (
        <div className="min-w-0 [&>div]:border [&>div]:border-line">
          <DiscordMessageView
            message={selected.payload}
            people={people}
            labelUnknownMentions
            time={
              selected.sentAt === null
                ? null
                : formatTime({ timestamp: selected.sentAt, now, timeZone })
            }
          />
        </div>
      )}
      {deliveries.length > 0 && !selected?.payload && (
        <p className="text-muted">Aucun message à afficher.</p>
      )}
      <OriginalMessage
        original={original}
        time={formatTime({ timestamp: event.receivedAt, now, timeZone })}
      />
    </section>
  );
}

/** Displays one received event and the history of its delivery attempts. */
export function MessagePage({
  model,
}: {
  model: ReturnType<typeof useMessageDetail>;
}) {
  const { query } = model;
  const detail = query.data;
  return (
    <>
      <div className="grid min-w-0 justify-items-start gap-f8">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-f5 text-[15px]/[23px] text-link"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
          Activité
        </Link>
        {detail && (
          <div className="grid min-w-0 gap-f5">
            <PageHeader title={activityEventLabel(detail.event.kind)} />
            <p className="max-w-[640px] text-[15px]/[23px] text-muted wrap-anywhere">
              <bdi>
                {applicationLabel(detail.event)}
                {detail.event.environment && `, ${detail.event.environment}`}
              </bdi>
              . Reçu{" "}
              {formatTime({
                timestamp: detail.event.receivedAt,
                now: detail.now,
                timeZone: detail.timeZone,
              })}
              .
            </p>
          </div>
        )}
      </div>
      {query.isPending && <Skeleton label="Chargement du message…" />}
      {query.isError && (
        <div className="grid justify-items-start gap-f8">
          <p role="alert" className="text-danger">
            Impossible de charger le message.
          </p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Réessayer
          </Button>
        </div>
      )}
      {detail && (
        <div className="flex min-w-0 flex-wrap items-start gap-f21">
          <DeliveryList
            event={detail.event}
            deliveries={detail.deliveries}
            now={detail.now}
            timeZone={detail.timeZone}
            actions={model}
          />
          <SentMessage key={detail.event.id} {...detail} />
        </div>
      )}
    </>
  );
}
