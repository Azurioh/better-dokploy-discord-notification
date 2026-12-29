import { formatBackupSize } from "@/shared/domain/backup-size";
import { EVENT_LABELS } from "@/shared/domain/event-labels";
import type { Rule, RuleCondition } from "@/shared/domain/rule";

/** French labels for conditions, grouped by the question they answer. */
export const CONDITION_GROUPS = [
  {
    label: "Où",
    fields: {
      project: "Projet",
      application: "Application",
      environment: "Environnement",
      server: "Serveur",
    },
  },
  {
    label: "Quoi",
    fields: {
      serviceType: "Type de service",
      databaseType: "Type de base",
      volume: "Volume",
      backupSize: "Taille de sauvegarde",
    },
  },
  { label: "Pourquoi", fields: { errorText: "Message d’erreur" } },
  { label: "Quand", fields: { time: "Heure" } },
] as const;

/** French comparisons shown in conditions and saved rule summaries. */
export const COMPARISONS = {
  is: "est",
  is_not: "n’est pas",
  contains: "contient",
  not_contains: "ne contient pas",
  above: "dépasse",
  below: "est sous",
  between: "entre",
  outside: "hors de",
} as const;

const SUBJECTS = {
  project: "le projet",
  application: "l’application",
  environment: "l’environnement",
  server: "le serveur",
  serviceType: "le type de service",
  databaseType: "le type de base",
  volume: "le volume",
  backupSize: "la taille",
  errorText: "le message d’erreur",
  time: "l’heure est",
} satisfies Record<RuleCondition["field"], string>;
const BACKUP_FAILURES = [
  "database_backup_failure",
  "volume_backup_failure",
  "dokploy_backup_failure",
] as const;
const LIST = new Intl.ListFormat("fr", { type: "disjunction" });
const FIRST_SUCCESS = "Première réussite après un échec";

function conditionText(condition: RuleCondition): string {
  let value: string;
  switch (condition.field) {
    case "backupSize":
      value = formatBackupSize(condition.value);
      break;
    case "time":
      value = `${condition.value.from} et ${condition.value.to}`;
      break;
    default:
      value = condition.value;
  }
  return `${SUBJECTS[condition.field]} ${COMPARISONS[condition.operator]} ${value}`;
}

/** Describes the selected notifications and their conditions in French. */
export function summarizeRule(rule: Rule): string {
  const events = [...new Set(rule.events)];
  const allBackupFailures = BACKUP_FAILURES.every((event) =>
    events.includes(event),
  );
  const labels: string[] = [];
  if (allBackupFailures) {
    labels.push(
      events.includes("late_backup")
        ? "Toute sauvegarde échouée ou en retard"
        : "Toute sauvegarde échouée",
    );
  }
  for (const event of events) {
    if (
      allBackupFailures &&
      (event === "late_backup" ||
        BACKUP_FAILURES.some((failure) => failure === event))
    ) {
      continue;
    }
    labels.push(
      event === "back_to_normal" ? FIRST_SUCCESS : EVENT_LABELS[event],
    );
  }
  const description = LIST.format(labels);
  if (rule.conditions.length) {
    return `${description}, si ${rule.conditions.map(conditionText).join(" et si ")}`;
  }
  return events.length === 1 && events[0] === "back_to_normal"
    ? `${description}, dans tous les projets`
    : description;
}
