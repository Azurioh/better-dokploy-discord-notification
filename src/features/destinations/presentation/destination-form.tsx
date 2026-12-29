import { useForm } from "@tanstack/react-form";
import { useHydrated } from "@tanstack/react-router";
import { useId, useState } from "react";
import {
  addDestinationInput,
  updateDestinationFields,
} from "@/features/destinations/domain/destination";
import { destinationErrorMessage } from "@/features/destinations/presentation/use-destinations";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

type Props = {
  onSave: (fields: { name: string; address: string }) => Promise<void>;
  editing?: { name: string; cancel: () => void };
};

const ADDRESS_HELP =
  "Dans Discord : Modifier le salon, Intégrations, Webhooks, Copier l’URL. Elle est masquée après l’ajout.";

/** Renders the add or inline edit form with the shared server contract. */
export function DestinationForm({ onSave, editing }: Props) {
  const id = useId();
  const ready = useHydrated();
  const [feedback, setFeedback] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const form = useForm({
    defaultValues: { name: editing?.name ?? "", address: "" },
    validators: {
      onSubmit: editing ? updateDestinationFields : addDestinationInput,
    },
    onSubmit: async ({ value, formApi }) => {
      setFeedback(null);
      try {
        await onSave(value);
        formApi.reset();
        setFeedback({ text: "Salon ajouté.", failed: false });
      } catch (error) {
        setFeedback({ text: destinationErrorMessage(error), failed: true });
      }
    },
  });

  return (
    <form
      method="post"
      className="flex w-full flex-col gap-f21"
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
            <form.Field name="name">
              {(field) => (
                <TextField
                  id={`${id}-name`}
                  label="Nom affiché"
                  placeholder="#nouveau-salon"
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
              <form.Field name="address">
                {(field) => (
                  <TextField
                    id={`${id}-address`}
                    label="Adresse du webhook Discord"
                    type="url"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder="https://discord.com/api/webhooks/…"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) =>
                      field.handleChange(event.currentTarget.value)
                    }
                    error={field.state.meta.errors[0]?.message}
                    required={!editing}
                  />
                )}
              </form.Field>
              <p className="text-[14px]/[21px] text-muted">
                {editing
                  ? "Laisse ce champ vide pour garder l’adresse actuelle."
                  : ADDRESS_HELP}
              </p>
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
                    ? "Enregistrer le salon"
                    : "Tester et ajouter"}
              </Button>
              {editing && (
                <Button variant="secondary" onClick={editing.cancel}>
                  Annuler
                </Button>
              )}
            </div>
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
