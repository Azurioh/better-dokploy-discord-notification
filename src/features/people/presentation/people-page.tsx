import { useId, useRef } from "react";
import { PersonForm } from "@/features/people/presentation/person-form";
import { PersonRow } from "@/features/people/presentation/person-row";
import type { PeopleViewModel } from "@/features/people/presentation/use-people";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Skeleton } from "@/shared/ui/skeleton";

const PANEL =
  "min-w-0 rounded-f13 border border-line bg-surface p-f13 md:p-f21";

/** Renders the people and roles list and the add form. */
export function PeoplePage({ model }: { model: PeopleViewModel }) {
  const listId = useId();
  const addId = useId();
  const addHeading = useRef<HTMLHeadingElement>(null);
  const { query } = model;
  const people = query.data;
  return (
    <>
      <div className="flex flex-col gap-f5">
        <PageHeader title="Personnes et rôles" />
        <p className="max-w-[640px] text-[15px]/[23px] text-muted">
          Donne un nom à ceux que tu veux prévenir, puis choisis-les dans tes
          règles.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-f21">
        <section
          aria-labelledby={listId}
          className={`${PANEL} flex flex-[999_1_300px] flex-col gap-f13 md:flex-[999_1_520px]`}
        >
          <h2 id={listId} className="text-[18px]/[26px] font-semibold">
            Dans ton carnet
          </h2>
          {query.isPending && <Skeleton label="Chargement du carnet…" />}
          {query.isError && (
            <p role="alert" className="text-danger">
              Le carnet n’a pas pu être chargé.{" "}
              <Button variant="secondary" onClick={() => void query.refetch()}>
                Réessayer
              </Button>
            </p>
          )}
          {people?.length === 0 && (
            <EmptyState
              message="Ton carnet est vide."
              action={
                <Button
                  variant="secondary"
                  onClick={() => addHeading.current?.focus()}
                >
                  Ajouter quelqu’un
                </Button>
              }
            />
          )}
          {people && people.length > 0 && (
            <ul>
              {people.map((person) => (
                <PersonRow key={person.id} person={person} actions={model} />
              ))}
            </ul>
          )}
          <p className="text-[15px]/[23px] text-muted">
            @everyone et @here sont toujours proposés dans les règles.
          </p>
        </section>
        <section
          aria-labelledby={addId}
          className={`${PANEL} flex flex-[1_1_300px] flex-col gap-f21`}
        >
          <h2
            id={addId}
            ref={addHeading}
            tabIndex={-1}
            className="text-[18px]/[26px] font-semibold"
          >
            Ajouter quelqu’un
          </h2>
          <PersonForm onSave={model.add} />
        </section>
      </div>
    </>
  );
}
