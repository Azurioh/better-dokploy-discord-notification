import { EVENT_LABELS } from "@/shared/domain/event-labels";
import type { Rule } from "@/shared/domain/rule";
import { Button } from "@/shared/ui/button";
import { ToggleChip } from "@/shared/ui/toggle-chip";

type Selection = Rule["events"];
type Props = {
  selected: Selection;
  error?: string;
  onChange: (events: Selection) => void;
};

const GROUPS = [
  {
    title: "Déploiement",
    events: ["deployment_success", "deployment_failure"],
  },
  {
    title: "Sauvegarde de base",
    events: ["database_backup_success", "database_backup_failure"],
  },
  {
    title: "Sauvegarde de volume",
    events: ["volume_backup_success", "volume_backup_failure"],
  },
  {
    title: "Sauvegarde de Dokploy",
    events: ["dokploy_backup_success", "dokploy_backup_failure"],
  },
  { title: "Nettoyage Docker", events: ["docker_cleanup"] },
  { title: "Redémarrage de Dokploy", events: ["dokploy_restart"] },
] as const;
const SITUATIONS = [
  {
    event: "back_to_normal",
    detail: "Première réussite après un échec, pour le même service.",
  },
  {
    event: "repeated_failures",
    detail: "3 échecs de suite pour le même service.",
  },
  { event: "late_backup", detail: "Aucune sauvegarde reçue depuis 26 heures." },
] as const;
const SHORTCUT_STYLE =
  "!text-link underline underline-offset-2 px-f13! font-medium!";
const EVENT_ROW =
  "flex flex-col gap-f8 border-t border-line py-f8 md:flex-row md:items-center md:justify-between";
const SUCCESSES = GROUPS.flatMap(({ events }): Selection => [...events]).filter(
  (event) => event.endsWith("_success"),
);
const FAILURES = GROUPS.flatMap(({ events }): Selection => [...events]).filter(
  (event) => event.endsWith("_failure"),
);

function outcomeLabel({
  event,
  pressed,
}: {
  event: Selection[number];
  pressed: boolean;
}) {
  if (event.endsWith("_success")) {
    return event.startsWith("deployment_") ? "Réussi" : "Réussie";
  }
  if (event.endsWith("_failure")) {
    return event.startsWith("deployment_") ? "Échoué" : "Échouée";
  }
  return pressed ? "Choisi" : "Choisir";
}

/** Edits the Dokploy event and relay situation selection. */
export function EventPicker({ selected, error, onChange }: Props) {
  function toggle(event: Selection[number]) {
    onChange(
      selected.includes(event)
        ? selected.filter((item) => item !== event)
        : [...selected, event],
    );
  }

  return (
    <div className="flex flex-col gap-f13">
      <h2 className="text-[18px]/[26px] font-semibold">Quand il se passe</h2>
      <div className="-ml-f13 flex flex-wrap gap-x-f8">
        <Button
          data-rule-field="events"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "rule-events-error" : undefined}
          variant="quiet"
          className={SHORTCUT_STYLE}
          onClick={() => onChange([...FAILURES])}
        >
          Tous les échecs
        </Button>
        <Button
          variant="quiet"
          className={SHORTCUT_STYLE}
          onClick={() => onChange([...SUCCESSES])}
        >
          Toutes les réussites
        </Button>
        <Button
          variant="quiet"
          className={SHORTCUT_STYLE}
          onClick={() => onChange([])}
        >
          Tout effacer
        </Button>
      </div>
      {error && (
        <p id="rule-events-error" role="alert" className="text-danger">
          {error}
        </p>
      )}
      <div className="grid">
        {GROUPS.map(({ title, events }) => (
          <div key={title} className={EVENT_ROW}>
            <h3 className="text-[15px]/[23px] font-semibold">{title}</h3>
            <div className="flex gap-f8 md:w-[228px] md:shrink-0">
              {events.map((event) => {
                const pressed = selected.includes(event);
                const label = outcomeLabel({ event, pressed });
                return (
                  <ToggleChip
                    key={event}
                    className="min-w-0 flex-1"
                    pressed={pressed}
                    aria-label={`${EVENT_LABELS[event]} – ${label}`}
                    onClick={() => toggle(event)}
                  >
                    {label}
                  </ToggleChip>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-f8 pt-f8">
        <h3 className="text-base/6 font-semibold">Repéré par le relais</h3>
        <div className="grid">
          {SITUATIONS.map(({ event, detail }) => {
            const pressed = selected.includes(event);
            const label = outcomeLabel({ event, pressed });
            return (
              <div
                key={event}
                className="flex items-center justify-between gap-f13 border-t border-line py-f8"
              >
                <div className="min-w-0 flex-1">
                  <h4 className="text-[15px]/[23px] font-semibold">
                    {EVENT_LABELS[event]}
                  </h4>
                  <p className="text-[15px]/[23px] text-muted">{detail}</p>
                </div>
                <ToggleChip
                  pressed={pressed}
                  aria-label={`${EVENT_LABELS[event]} – ${label}`}
                  onClick={() => toggle(event)}
                >
                  {label}
                </ToggleChip>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
