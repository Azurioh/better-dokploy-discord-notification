import { useEffect, useRef, useState } from "react";
import type { RuleDestination } from "@/features/rules/application/ports";
import { Button } from "@/shared/ui/button";
import { SelectField } from "@/shared/ui/select-field";

type Props = {
  destinations: RuleDestination[];
  selected: number | null;
  onChange: (value: number | null) => Promise<void>;
};

/** Shows the current fallback and lets the owner select it in place. */
export function DefaultDestinationCard({
  destinations,
  selected,
  onChange,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const select = useRef<HTMLSelectElement>(null);
  const name = destinations.find(({ id }) => id === selected)?.name;

  useEffect(() => {
    if (expanded) {
      select.current?.focus();
    }
  }, [expanded]);

  async function change(value: string) {
    setPending(true);
    setError("");
    try {
      await onChange(value ? Number(value) : null);
    } catch {
      setError("Le salon par défaut n’a pas changé. Réessaie.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="flex flex-col items-start gap-f13 md:flex-row md:items-center md:justify-between rounded-f13 border border-line bg-surface p-f13 md:p-f21"
      aria-labelledby="fallback-heading"
    >
      <div className="grid min-w-0 gap-f3">
        <h2 id="fallback-heading" className="text-[18px]/[26px] font-semibold">
          Quand aucune règle ne correspond
        </h2>
        <p className="text-[15px]/[23px] text-muted">
          {name
            ? `Le message est gardé dans Activité et envoyé vers ${name}.`
            : "Le message est gardé dans Activité et n’est envoyé nulle part."}
        </p>
      </div>
      {!expanded && (
        <Button
          className="w-full md:w-auto md:shrink-0"
          variant="secondary"
          onClick={() => setExpanded(true)}
        >
          Choisir un salon par défaut
        </Button>
      )}
      {expanded && (
        <div className="w-full md:max-w-[400px]">
          <SelectField
            ref={select}
            id="fallback-destination"
            label="Salon par défaut"
            value={selected ?? ""}
            disabled={pending}
            error={error}
            onChange={(event) => void change(event.currentTarget.value)}
          >
            <option value="">Aucun</option>
            {destinations.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        </div>
      )}
    </section>
  );
}
