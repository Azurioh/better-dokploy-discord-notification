import { useState } from "react";
import type { Person } from "@/features/people/domain/person";
import { PersonForm } from "@/features/people/presentation/person-form";
import {
  type PeopleViewModel,
  personErrorMessage,
} from "@/features/people/presentation/use-people";
import { Button } from "@/shared/ui/button";
import { ConfirmInline } from "@/shared/ui/confirm-inline";

function usage(count: number): string {
  if (count === 0) {
    return "Dans aucune règle";
  }
  return `Dans ${count} ${count === 1 ? "règle" : "règles"}`;
}

/** Shows a person or role and its inline actions. */
export function PersonRow({
  person,
  actions,
}: {
  person: Person;
  actions: Pick<PeopleViewModel, "update" | "remove">;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const { id, name, kind, discordId, ruleCount } = person;

  async function remove() {
    setPending(true);
    setFeedback(null);
    try {
      await actions.remove(id);
      setMode("view");
    } catch (error) {
      setFeedback({ text: personErrorMessage(error), failed: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="flex flex-col gap-f13 border-t border-line py-f13">
      <div className="flex items-center justify-between gap-f13">
        <div className="flex min-w-0 flex-col gap-f3 break-words">
          <span className="text-base/6">
            <span className="rounded-f3 bg-mention px-f2 font-medium text-mention-ink">
              @{name}
            </span>
          </span>
          <span className="text-[15px]/[23px] text-muted">
            {kind === "user" ? "Personne" : "Rôle"}. {usage(ruleCount)}
          </span>
        </div>
        {mode === "view" && (
          <Button
            variant="secondary"
            onClick={() => {
              setFeedback(null);
              setMode("edit");
            }}
          >
            Modifier
          </Button>
        )}
      </div>
      {mode === "edit" && (
        <PersonForm
          editing={{
            fields: { name, kind, discordId },
            cancel: () => setMode("view"),
            remove: () => setMode("delete"),
          }}
          onSave={async (fields) => {
            await actions.update({ ...fields, id });
            setMode("view");
            setFeedback({ text: "Entrée modifiée.", failed: false });
          }}
        />
      )}
      {mode === "delete" && (
        <ConfirmInline
          message={`Supprimer « @${name} » ?`}
          action="Supprimer du carnet"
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
