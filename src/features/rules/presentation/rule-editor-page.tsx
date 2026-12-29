import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { RuleEditorData } from "@/features/rules/application/get-rule-editor.use-case";
import { ConditionList } from "@/features/rules/presentation/condition-list";
import { EventPicker } from "@/features/rules/presentation/event-picker";
import { MessageFields } from "@/features/rules/presentation/message-fields";
import { RuleMatches } from "@/features/rules/presentation/rule-matches";
import { RulePreview } from "@/features/rules/presentation/rule-preview";
import { ruleEditorQuery } from "@/features/rules/presentation/rules.queries";
import {
  type RuleEditorViewModel,
  useRuleEditor,
} from "@/features/rules/presentation/use-rule-editor";
import { Button } from "@/shared/ui/button";
import { ConfirmInline } from "@/shared/ui/confirm-inline";
import { ChevronBackIcon } from "@/shared/ui/icons";
import { PageHeader } from "@/shared/ui/page-header";
import { TextField } from "@/shared/ui/text-field";
import { ToggleChip } from "@/shared/ui/toggle-chip";

const PANEL =
  "grid min-w-0 gap-f13 rounded-f13 border border-line bg-surface p-f13 md:p-f21";
const BACK_LINK =
  "inline-flex min-h-[44px] items-center gap-f5 self-start text-[15px]/[23px] text-link";

function toggleId(params: { ids: string[]; id: string }) {
  const { ids, id } = params;
  return ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
}

function SaveButton({
  model,
  className,
}: {
  model: RuleEditorViewModel;
  className: string;
}) {
  return (
    <div className={className}>
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        disabled={model.pending}
      >
        {model.pending
          ? "Enregistrement…"
          : model.saved
            ? "Règle enregistrée"
            : "Enregistrer la règle"}
      </Button>
      <span className="sr-only" role="status">
        {model.saved && "Règle enregistrée"}
      </span>
    </div>
  );
}

function RoutingFields({ model }: { model: RuleEditorViewModel }) {
  const { draft, destinations, people, errors } = model;
  const targetError = errors.destinationIds;
  const mentionError = errors.personIds;
  return (
    <>
      <section className={PANEL}>
        <h2 className="text-[18px]/[26px] font-semibold">Envoyer vers</h2>
        {destinations.length ? (
          <div className="flex flex-wrap gap-f8">
            {destinations.map(({ id, name }, index) => (
              <ToggleChip
                key={id}
                data-rule-field={index === 0 ? "destinationIds" : undefined}
                aria-invalid={Boolean(targetError)}
                aria-describedby={
                  targetError ? "rule-destinations-error" : undefined
                }
                pressed={draft.destinationIds.includes(String(id))}
                onClick={() =>
                  model.change({
                    field: "destinationIds",
                    value: toggleId({
                      ids: draft.destinationIds,
                      id: String(id),
                    }),
                  })
                }
              >
                {name}
              </ToggleChip>
            ))}
          </div>
        ) : (
          <Link
            to="/destinations"
            data-rule-field="destinationIds"
            className={BACK_LINK}
          >
            Ajouter un salon dans Destinations
          </Link>
        )}
        {targetError && (
          <p id="rule-destinations-error" className="text-danger" role="alert">
            {targetError}
          </p>
        )}
      </section>
      <section className={PANEL}>
        <div className="grid gap-f3">
          <h2 className="text-[18px]/[26px] font-semibold">Prévenir</h2>
          <p className="text-[15px]/[23px] text-muted">
            Ces personnes ou rôles reçoivent une notification Discord.
          </p>
        </div>
        <div className="flex flex-wrap gap-f8">
          {people.map(({ id, name }) => (
            <ToggleChip
              key={id}
              pressed={draft.personIds.includes(id)}
              onClick={() =>
                model.change({
                  field: "personIds",
                  value: toggleId({ ids: draft.personIds, id }),
                })
              }
            >
              @{name}
            </ToggleChip>
          ))}
          <ToggleChip
            data-rule-field="personIds"
            aria-describedby={mentionError ? "rule-mentions-error" : undefined}
            pressed={draft.mentionHere}
            onClick={() =>
              model.change({ field: "mentionHere", value: !draft.mentionHere })
            }
          >
            @here
          </ToggleChip>
          <ToggleChip
            pressed={draft.mentionEveryone}
            onClick={() =>
              model.change({
                field: "mentionEveryone",
                value: !draft.mentionEveryone,
              })
            }
          >
            @everyone
          </ToggleChip>
        </div>
        {mentionError && (
          <p id="rule-mentions-error" className="text-danger" role="alert">
            {mentionError}
          </p>
        )}
      </section>
    </>
  );
}

function RuleEditorPage({ data }: { data: RuleEditorData }) {
  const model = useRuleEditor(data);
  const [deleting, setDeleting] = useState(false);
  const name = data.saved?.rule.name;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!model.pending) {
          void model.save();
        }
      }}
      className="grid min-w-0 gap-f21 md:gap-f34"
    >
      <header className="flex min-w-0 flex-col gap-f5 md:flex-row md:items-end md:justify-between md:gap-f21">
        <div className="grid min-w-0 justify-items-start gap-f8 wrap-anywhere">
          <Link to="/regles" className={BACK_LINK}>
            <ChevronBackIcon />
            Règles
          </Link>
          <PageHeader title={name ?? "Nouvelle règle"} />
        </div>
        <SaveButton model={model} className="hidden shrink-0 md:block" />
      </header>
      {model.error && (
        <p className="text-danger" role="alert">
          {model.error}
        </p>
      )}
      <fieldset
        disabled={model.pending}
        className="grid min-w-0 items-start gap-f21 md:grid-cols-[minmax(0,1fr)_min(40%,400px)]"
      >
        <div className="grid min-w-0 gap-f21">
          <div className="min-w-0">
            <TextField
              id="rule-name"
              label="Nom de la règle"
              data-rule-field="name"
              error={model.errors.name}
              value={model.draft.name}
              onChange={(event) =>
                model.change({
                  field: "name",
                  value: event.currentTarget.value,
                })
              }
            />
          </div>
          <section className={PANEL}>
            <EventPicker
              selected={model.draft.events}
              error={model.errors.events}
              onChange={(value) => model.change({ field: "events", value })}
            />
          </section>
          <section className={PANEL}>
            <ConditionList
              conditions={model.draft.conditions}
              events={model.draft.events}
              choices={data.choices}
              errors={model.errors}
              onChange={(value) => model.change({ field: "conditions", value })}
            />
          </section>
          <RoutingFields model={model} />
          <section className={PANEL}>
            <MessageFields
              draft={model.draft}
              errors={model.errors}
              onTemplate={model.change}
              onDetails={(value) =>
                model.change({ field: "keepDetails", value })
              }
            />
          </section>
        </div>
        <aside className="grid min-w-0 gap-f21 md:sticky md:top-f21">
          <RulePreview model={model} />
          <RuleMatches
            matches={model.matches}
            total={data.recent.length}
            timeZone={data.timeZone}
            events={model.draft.events}
          />
        </aside>
      </fieldset>
      <SaveButton model={model} className="md:hidden" />
      {name &&
        (deleting ? (
          <ConfirmInline
            message={`Supprimer la règle « ${name} » ?`}
            action="Supprimer la règle"
            pending={model.pending}
            onCancel={() => setDeleting(false)}
            onConfirm={() => void model.remove()}
          />
        ) : (
          <Button
            variant="quiet"
            className="w-full text-danger! md:w-auto md:justify-self-start"
            disabled={model.pending}
            onClick={() => setDeleting(true)}
          >
            Supprimer la règle
          </Button>
        ))}
      {model.departure.status === "blocked" && (
        <div
          className="fixed inset-x-f13 bottom-f89 z-10 md:bottom-f34 md:left-1/2 md:w-[480px] md:-translate-x-1/2"
          role="alert"
        >
          <ConfirmInline
            message="Les modifications ne sont pas enregistrées. Quitter la règle ?"
            action="Quitter sans enregistrer"
            pending={false}
            onCancel={model.departure.reset}
            onConfirm={model.departure.proceed}
          />
        </div>
      )}
    </form>
  );
}

/** Loads an authenticated editor with retry feedback for read failures. */
export function RuleEditorScreen({
  id,
  initial,
}: {
  id?: number;
  initial?: RuleEditorData;
}) {
  const query = useQuery({ ...ruleEditorQuery(id), initialData: initial });
  if (query.data) {
    return <RuleEditorPage key={id ?? "new"} data={query.data} />;
  }
  return (
    <div className="grid justify-items-start gap-f13">
      <Link to="/regles" className={BACK_LINK}>
        <ChevronBackIcon />
        Règles
      </Link>
      {query.isPending ? (
        <p role="status">Chargement de la règle…</p>
      ) : (
        <>
          <p role="alert">La règle n’a pas pu être chargée.</p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Réessayer
          </Button>
        </>
      )}
    </div>
  );
}
