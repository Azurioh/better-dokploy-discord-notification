import { useForm } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { useId, useState } from "react";
import {
  type PersonFields,
  personInput,
} from "@/features/people/domain/person";
import { personErrorMessage } from "@/features/people/presentation/use-people";
import { Button } from "@/shared/ui/button";
import { RadioGroup } from "@/shared/ui/radio-group";
import { TextField } from "@/shared/ui/text-field";

const DEFAULT_FIELDS: PersonFields = { kind: "user", name: "", discordId: "" };
const KINDS = [
  { value: "user", label: "Personne" },
  { value: "role", label: "Rôle" },
] as const;

/** Renders the shared add and inline edit form for people. */
export function PersonForm({
  onSave,
  editing,
}: {
  onSave: (fields: PersonFields) => Promise<void>;
  editing?: { fields: PersonFields; cancel: () => void; remove: () => void };
}) {
  const id = useId();
  const ready = useHydrated();
  const [feedback, setFeedback] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const form = useForm({
    defaultValues: editing?.fields ?? DEFAULT_FIELDS,
    validators: { onSubmit: personInput },
    onSubmit: async ({ value, formApi }) => {
      setFeedback(null);
      try {
        await onSave(value);
        if (!editing) {
          formApi.reset();
          setFeedback({ text: "Entrée ajoutée au carnet.", failed: false });
        }
      } catch (error) {
        setFeedback({ text: personErrorMessage(error), failed: true });
      }
    },
  });
  return (
    <form
      method="post"
      className="flex flex-col gap-f13"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(pending) => (
          <fieldset
            disabled={!ready || pending}
            className="flex min-w-0 flex-col gap-f21"
          >
            <form.Field name="kind">
              {(field) => (
                <RadioGroup
                  label="Type"
                  value={field.state.value}
                  options={KINDS}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            <form.Field name="name">
              {(field) => (
                <TextField
                  id={`${id}-name`}
                  label="Nom"
                  placeholder="Camille"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) =>
                    field.handleChange(event.currentTarget.value)
                  }
                  error={field.state.meta.errors[0]?.message}
                  required
                />
              )}
            </form.Field>
            <div className="flex flex-col gap-f5">
              <form.Field name="discordId">
                {(field) => (
                  <TextField
                    id={`${id}-discord`}
                    label="Identifiant Discord"
                    inputMode="numeric"
                    placeholder="17 à 20 chiffres"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) =>
                      field.handleChange(event.currentTarget.value)
                    }
                    error={field.state.meta.errors[0]?.message}
                    required
                  />
                )}
              </form.Field>
              <form.Subscribe selector={(state) => state.values.kind}>
                {(kind) => (
                  <p className="text-[14px]/[21px] text-muted">
                    {kind === "role"
                      ? "Copie l’identifiant du rôle dans les paramètres du serveur Discord."
                      : "Active le mode développeur dans Discord, puis clic droit sur la personne, Copier l’identifiant."}
                  </p>
                )}
              </form.Subscribe>
            </div>
            <div className="flex flex-wrap gap-f8">
              <Button
                variant="primary"
                type="submit"
                className="w-full md:flex-1"
              >
                {pending
                  ? "Enregistrement…"
                  : editing
                    ? "Enregistrer dans le carnet"
                    : "Ajouter au carnet"}
              </Button>
              {editing && (
                <Button variant="secondary" onClick={editing.cancel}>
                  Annuler
                </Button>
              )}
            </div>
            {editing && (
              <Button
                className="self-start text-danger"
                variant="quiet"
                onClick={editing.remove}
              >
                Supprimer du carnet
              </Button>
            )}
          </fieldset>
        )}
      </form.Subscribe>
      {feedback && (
        <p
          role={feedback.failed ? "alert" : "status"}
          className={feedback.failed ? "text-danger" : "text-success"}
        >
          {feedback.text}
        </p>
      )}
    </form>
  );
}
