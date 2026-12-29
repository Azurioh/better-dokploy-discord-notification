import { Link } from "@tanstack/react-router";
import type {
  ActivityDelivery,
  ActivityEvent,
} from "@/features/activity/application/ports";
import type { useMessageDetail } from "@/features/activity/presentation/use-message-detail";
import { failureMessages } from "@/shared/discord/failure-messages";
import { RESTORE_ABANDONED } from "@/shared/domain/restore-abandoned";
import { Button } from "@/shared/ui/button";

type ResendActions = Pick<
  ReturnType<typeof useMessageDetail>,
  "submitResend" | "resendPending" | "resendError" | "resendingId"
>;

function hour({
  timestamp,
  timeZone,
}: {
  timestamp: number;
  timeZone: string;
}) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(timestamp);
}

function deliveryStatus(input: {
  delivery: ActivityDelivery;
  now: number;
  timeZone: string;
}) {
  const { delivery, now, timeZone } = input;
  if (delivery.status === "sent" && delivery.sentAt !== null) {
    return {
      label: `Envoyé à ${hour({ timestamp: delivery.sentAt, timeZone })}`,
      style: "text-success",
    };
  }
  if (delivery.status === "failed") {
    return { label: "Échec", style: "text-danger" };
  }
  if (delivery.failedAt !== null) {
    return { label: "Renvoi en cours", style: "text-link" };
  }
  if (
    delivery.status === "pending" &&
    delivery.nextAttemptAt !== null &&
    delivery.nextAttemptAt > now
  ) {
    return {
      label: `Prochain essai à ${hour({ timestamp: delivery.nextAttemptAt, timeZone })}`,
      style: "text-link",
    };
  }
  return { label: "En attente", style: "text-link" };
}

function resendErrorText(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error ? error.code : null;
  switch (code) {
    case "sending_paused":
      return failureMessages.sending_paused.message;
    case "webhook_refused":
      return "Remplace l’adresse de ce salon avant de renvoyer.";
    case "destination_deleted":
      return "Ce salon a été supprimé de Relais.";
    case "recipient_confirmation_required":
      return "Le salon a changé. Vérifie le salon avant de renvoyer.";
    case "delivery_not_failed":
      return "Cet envoi a déjà été mis à jour.";
    default:
      return "Impossible de renvoyer le message. Réessaie.";
  }
}

function DeliveryFailure({
  delivery,
  actions,
}: {
  delivery: ActivityDelivery;
  actions: ResendActions;
}) {
  const replaceAddress =
    delivery.destinationStatus === "refused" ||
    delivery.failureCode === "address_unreadable";
  const submitting =
    actions.resendPending && actions.resendingId === delivery.id;
  return (
    <>
      <p className="text-muted">{failureSentence(delivery.failureCode)}</p>
      {delivery.destinationStatus !== null &&
        delivery.failureCode !== "rule_mentions_over_limit" &&
        delivery.failureCode !== RESTORE_ABANDONED && (
          <div className="flex flex-wrap gap-f8">
            {replaceAddress && (
              <Link
                to="/destinations"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-f8 border border-brand bg-brand px-f21 py-f8 text-[15px]/[20px] font-semibold text-on-brand md:w-auto"
              >
                Remplacer l’adresse
              </Link>
            )}
            <Button
              variant={replaceAddress ? "secondary" : "primary"}
              className="w-full md:w-auto"
              disabled={actions.resendPending}
              onClick={() =>
                void actions.submitResend({
                  id: delivery.id,
                  recipientConfirmation: delivery.resendRecipient?.confirmation,
                })
              }
            >
              {submitting ? "Renvoi…" : "Renvoyer"}
              {!submitting && delivery.resendRecipient && (
                <>
                  {" "}
                  vers <bdi>{delivery.resendRecipient.name}</bdi>
                </>
              )}
            </Button>
          </div>
        )}
      {actions.resendingId === delivery.id && actions.resendError && (
        <p role="alert" className="text-danger">
          {resendErrorText(actions.resendError)}
        </p>
      )}
    </>
  );
}

function failureSentence(code: string | null) {
  switch (code) {
    case RESTORE_ABANDONED:
      return "Cet envoi a été abandonné lors de la restauration.";
    case "rule_mentions_over_limit":
      return "Les mentions de cette règle ne tenaient pas dans le message Discord. Modifie la règle pour les prochains messages.";
    case "destination_deleted":
      return "Le salon a été supprimé de Relais.";
    case "recipient_changed":
      return "L’adresse de ce salon a changé depuis la préparation du message.";
    case "address_unreadable":
      return "Relais ne peut plus lire l’adresse de ce salon.";
    case "uncertain":
      return failureMessages.delivery_uncertain.message;
    case "expired":
      return failureMessages.rate_limited.message;
    default:
      return (
        Object.entries(failureMessages).find(([key]) => key === code)?.[1]
          .message ?? "Relais n’a pas pu envoyer le message à ce salon."
      );
  }
}

function RuleLabel({ delivery }: { delivery: ActivityDelivery }) {
  if (delivery.ruleId !== null) {
    return (
      <p className="text-muted">
        Règle appliquée :{" "}
        <Link
          to="/regles/$ruleId"
          params={{ ruleId: String(delivery.ruleId) }}
          className="relative text-link underline after:absolute after:inset-x-0 after:top-1/2 after:h-[44px] after:-translate-y-1/2 after:content-['']"
        >
          <bdi>{delivery.ruleName}</bdi>
        </Link>
      </p>
    );
  }
  if (delivery.ruleName) {
    return (
      <p className="text-muted">
        Règle appliquée : <bdi>{delivery.ruleName}</bdi>
      </p>
    );
  }
  return <p className="text-muted">Salon par défaut</p>;
}

function emptyDeliveries(event: ActivityEvent) {
  if (event.kind === RESTORE_ABANDONED) {
    return "Les envois de ce message ont été abandonnés lors de la restauration.";
  }
  if (event.kind === "test") {
    return "C’est un test de Dokploy. Aucun message n’a été envoyé sur Discord.";
  }
  if (!event.processed) {
    return "Relais prépare le message.";
  }
  return "Aucune règle ne correspond à ce message.";
}

/** Renders delivery history grouped by the rule that created each send. */
export function DeliveryList({
  event,
  deliveries,
  now,
  timeZone,
  actions,
}: {
  event: ActivityEvent;
  deliveries: ActivityDelivery[];
  now: number;
  timeZone: string;
  actions: ResendActions;
}) {
  const groups = new Map<string, ActivityDelivery[]>();
  for (const delivery of deliveries) {
    const group = groups.get(delivery.ruleKey);
    if (group) {
      group.push(delivery);
    } else {
      groups.set(delivery.ruleKey, [delivery]);
    }
  }
  return (
    <section className="grid min-w-0 flex-[1_1_340px] gap-f13 rounded-f13 border border-line bg-surface p-f13 text-[15px]/[23px] wrap-anywhere md:p-f21">
      <h2 className="text-[18px]/[26px] font-semibold">Envois</h2>
      {groups.size === 0 && (
        <p className="text-muted">{emptyDeliveries(event)}</p>
      )}
      {Array.from(groups, ([key, group]) => (
        <div key={key} className="grid gap-f13">
          <RuleLabel delivery={group[0]} />
          <ul>
            {group.map((delivery) => {
              const { label, style } = deliveryStatus({
                delivery,
                now,
                timeZone,
              });
              return (
                <li
                  key={delivery.id}
                  className="grid gap-f13 border-t border-line py-f21"
                >
                  <div className="flex flex-wrap justify-between gap-x-f13 gap-y-f5">
                    <strong className="font-semibold">
                      <bdi>
                        {delivery.channel.startsWith("#")
                          ? delivery.channel
                          : `#${delivery.channel}`}
                      </bdi>
                    </strong>
                    <span
                      className={`inline-flex items-center gap-f8 ${style}`}
                      role="status"
                    >
                      <span
                        className="size-f8 shrink-0 rounded-full bg-current"
                        aria-hidden="true"
                      />
                      {label}
                    </span>
                  </div>
                  {delivery.retryChannel && (
                    <p className="text-muted">
                      Renvoi vers <bdi>{delivery.retryChannel}</bdi>
                    </p>
                  )}
                  {delivery.status === "failed" && (
                    <DeliveryFailure delivery={delivery} actions={actions} />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
