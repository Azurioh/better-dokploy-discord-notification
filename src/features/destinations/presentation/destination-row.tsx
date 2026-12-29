import { useState } from "react";
import type { Destination } from "@/features/destinations/domain/destination";
import { DestinationForm } from "@/features/destinations/presentation/destination-form";
import {
  type DestinationsViewModel,
  destinationErrorMessage,
} from "@/features/destinations/presentation/use-destinations";
import { Button } from "@/shared/ui/button";
import { ConfirmInline } from "@/shared/ui/confirm-inline";

function usage(count: number): string {
  if (count === 0) {
    return "Utilisé par aucune règle";
  }
  return `Utilisé par ${count} ${count === 1 ? "règle" : "règles"}`;
}

function status(params: { destination: Destination; timeZone: string }) {
  const { destination, timeZone } = params;
  if (destination.status === "refused") {
    return { label: "Adresse refusée par Discord", tone: "text-danger" };
  }
  if (destination.lastSentAt === null) {
    return { label: "Aucun envoi pour l’instant", tone: "text-muted" };
  }
  const time = new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(destination.lastSentAt);
  return { label: `Dernier envoi à ${time}`, tone: "text-success" };
}

/** Shows a destination's public summary and inline actions. */
export function DestinationRow({
  destination,
  timeZone,
  actions,
}: {
  destination: Destination;
  timeZone: string;
  actions: Pick<DestinationsViewModel, "test" | "update" | "remove">;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const { id, name, webhookName, ruleCount } = destination;
  const delivery = status({ destination, timeZone });

  async function sendTest() {
    setPending(true);
    setFeedback(null);
    try {
      const result = await actions.test(id);
      setFeedback(
        result.status === "sent"
          ? { text: "Message de test envoyé.", failed: false }
          : { text: destinationErrorMessage(result), failed: true },
      );
    } catch (error) {
      setFeedback({ text: destinationErrorMessage(error), failed: true });
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setFeedback(null);
    try {
      await actions.remove(id);
      setMode("view");
    } catch (error) {
      setFeedback({ text: destinationErrorMessage(error), failed: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="flex flex-col gap-f13 border-t border-line py-f21">
      <div className="flex flex-col items-start justify-between gap-x-f21 gap-y-f13 md:flex-row md:flex-wrap md:items-center">
        <div className="flex min-w-0 flex-col gap-f3 break-words md:flex-[1_1_220px]">
          <strong className="text-[17px]/[24px] font-semibold">{name}</strong>
          <span className="text-[15px]/[23px] text-muted">
            Webhook {webhookName}. {usage(ruleCount)}
          </span>
          <span
            className={`inline-flex items-center gap-f8 text-[15px]/[23px] ${delivery.tone}`}
          >
            <span
              aria-hidden="true"
              className="size-f8 shrink-0 rounded-full bg-current"
            />
            {delivery.label}
          </span>
        </div>
        {mode === "view" && (
          <div className="flex w-full flex-wrap gap-f8 md:w-auto">
            <Button
              className="flex-1 md:flex-none"
              variant="secondary"
              disabled={pending}
              onClick={() => void sendTest()}
            >
              {pending ? "Envoi du test…" : "Envoyer un test"}
            </Button>
            <Button
              className="flex-1 md:flex-none"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setFeedback(null);
                setMode("edit");
              }}
            >
              Modifier
            </Button>
          </div>
        )}
      </div>
      {mode === "edit" && (
        <>
          <DestinationForm
            editing={{ name, cancel: () => setMode("view") }}
            onSave={async (fields) => {
              await actions.update({ ...fields, id });
              setMode("view");
              setFeedback({ text: "Salon modifié.", failed: false });
            }}
          />
          <Button
            className="self-start text-danger"
            variant="quiet"
            onClick={() => setMode("delete")}
          >
            Supprimer le salon
          </Button>
        </>
      )}
      {mode === "delete" && (
        <ConfirmInline
          message={`Supprimer « ${name} » ?`}
          action="Supprimer le salon"
          pending={pending}
          onConfirm={() => void remove()}
          onCancel={() => {
            setFeedback(null);
            setMode("edit");
          }}
        />
      )}
      {feedback && (
        <p
          role={feedback.failed ? "alert" : "status"}
          className={
            feedback.failed ? "break-words text-danger" : "text-success"
          }
        >
          {feedback.text}
        </p>
      )}
    </li>
  );
}
