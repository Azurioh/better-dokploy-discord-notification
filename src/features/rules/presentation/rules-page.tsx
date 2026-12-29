import { Link } from "@tanstack/react-router";
import { summarizeRule } from "@/features/rules/domain/summarize-rule";
import { DefaultDestinationCard } from "@/features/rules/presentation/default-destination-card";
import type { RuleListViewModel } from "@/features/rules/presentation/use-rule-list";
import { Button } from "@/shared/ui/button";
import { CheckboxField } from "@/shared/ui/checkbox-field";
import { PageHeader } from "@/shared/ui/page-header";

const LIST = new Intl.ListFormat("fr");
const CREATE_STYLE =
  "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-f8 bg-brand px-f21 py-f8 text-[15px]/[20px] font-semibold text-on-brand";

/** Shows the owner's routing rules and fallback settings. */
export function RulesPage({ model }: { model: RuleListViewModel }) {
  const { query } = model;
  const data = query.data;
  return (
    <div className="flex min-w-0 flex-col gap-f21 md:gap-f34">
      <header className="flex flex-col gap-f13 md:flex-row md:items-end md:justify-between md:gap-f34">
        <div className="flex flex-col gap-f5">
          <PageHeader title="Règles" />
          <p className="max-w-[640px] text-[15px]/[23px] text-muted">
            Chaque règle dit quels messages partent, vers quels salons et avec
            quel texte. Un message peut suivre plusieurs règles.
          </p>
        </div>
        <Link to="/regles/nouvelle" className={CREATE_STYLE}>
          Créer une règle
        </Link>
      </header>
      {query.isPending && <p role="status">Chargement des règles…</p>}
      {!data && query.isError && (
        <div className="flex flex-col items-start gap-f13">
          <p role="alert">Les règles n’ont pas pu être chargées.</p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Réessayer
          </Button>
        </div>
      )}
      {data && (
        <>
          {data.rules.length === 0 && (
            <p className="rounded-f13 border border-line bg-surface p-f21 text-muted">
              Tu n’as pas encore de règle. Crée une règle pour choisir les
              messages à envoyer.
            </p>
          )}
          {data.rules.length > 0 && (
            <ul className="grid gap-f13">
              {data.rules.map(({ id, rule }) => {
                const targets = data.destinations
                  .filter((destination) =>
                    rule.destinationIds.includes(String(destination.id)),
                  )
                  .map(({ name }) => name);
                const mentions = data.people
                  .filter((person) => rule.personIds.includes(person.id))
                  .map(({ name }) => `@${name}`);
                if (rule.mentionHere) {
                  mentions.push("@here");
                }
                if (rule.mentionEveryone) {
                  mentions.push("@everyone");
                }
                const error = model.errors.get(id);
                return (
                  <li
                    key={id}
                    className="relative flex min-w-0 items-center justify-between gap-f13 rounded-f13 border border-line bg-surface p-f13 md:p-f21"
                  >
                    <div className="grid min-w-0 flex-1 gap-f5 wrap-anywhere">
                      <h2 className="text-[17px]/[26px] font-semibold">
                        <Link
                          to="/regles/$ruleId"
                          params={{ ruleId: String(id) }}
                          className="after:absolute after:inset-0"
                        >
                          {rule.name}
                        </Link>
                      </h2>
                      <p className="text-[15px]/[23px] text-muted">
                        {summarizeRule(rule)}
                      </p>
                      <p className="text-[15px]/[23px]">
                        Vers {LIST.format(targets)}
                        {mentions.length > 0 && (
                          <>
                            , en prévenant{" "}
                            <span className="rounded-f3 bg-mention px-f2 font-medium text-mention-ink">
                              {LIST.format(mentions)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="relative flex w-[55px] shrink-0 flex-col items-center md:w-auto">
                      <CheckboxField
                        checked={model.optimistic.get(id) ?? rule.active}
                        disabled={model.optimistic.has(id)}
                        onChange={(event) =>
                          void model.toggle({
                            id,
                            active: event.currentTarget.checked,
                          })
                        }
                      >
                        Active
                      </CheckboxField>
                      {error && (
                        <p role="alert" className="text-danger">
                          {error}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <DefaultDestinationCard
            destinations={data.destinations}
            selected={data.defaultDestinationId}
            onChange={model.setFallback}
          />
        </>
      )}
    </div>
  );
}
