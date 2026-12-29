import { useId, useRef } from "react";
import { DestinationForm } from "@/features/destinations/presentation/destination-form";
import { DestinationRow } from "@/features/destinations/presentation/destination-row";
import type { DestinationsViewModel } from "@/features/destinations/presentation/use-destinations";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { Skeleton } from "@/shared/ui/skeleton";

const PANEL =
  "min-w-0 rounded-f13 border border-line bg-surface p-f13 md:p-f21";

/** Renders the destination list and the add form. */
export function DestinationsPage({ model }: { model: DestinationsViewModel }) {
  const listId = useId();
  const addId = useId();
  const addHeading = useRef<HTMLHeadingElement>(null);
  const { query } = model;
  const data = query.data;
  const count = data?.destinations.length ?? 0;
  return (
    <>
      <div className="flex flex-col gap-f5">
        <PageHeader title="Destinations" />
        <p className="max-w-[640px] text-[15px]/[23px] text-muted">
          Les salons Discord qui peuvent recevoir des messages.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-f21">
        <section
          aria-labelledby={listId}
          className={`${PANEL} flex flex-[999_1_300px] flex-col gap-f13 md:flex-[999_1_520px]`}
        >
          <h2 id={listId} className="text-[18px]/[26px] font-semibold">
            {data
              ? `${count} ${count === 1 ? "salon" : "salons"}`
              : "Salons Discord"}
          </h2>
          {query.isPending && <Skeleton label="Chargement des salons…" />}
          {query.isError && (
            <p role="alert" className="text-danger">
              Les salons n’ont pas pu être chargés.{" "}
              <Button variant="secondary" onClick={() => void query.refetch()}>
                Réessayer
              </Button>
            </p>
          )}
          {data && count === 0 && (
            <EmptyState
              message="Aucun salon pour l’instant."
              action={
                <Button
                  variant="secondary"
                  onClick={() => addHeading.current?.focus()}
                >
                  Ajouter un salon
                </Button>
              }
            />
          )}
          {data && count > 0 && (
            <ul>
              {data.destinations.map((destination) => (
                <DestinationRow
                  key={destination.id}
                  destination={destination}
                  timeZone={data.timeZone}
                  actions={model}
                />
              ))}
            </ul>
          )}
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
            Ajouter un salon
          </h2>
          <DestinationForm onSave={model.add} />
        </section>
      </div>
    </>
  );
}
