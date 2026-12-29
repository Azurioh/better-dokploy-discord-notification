import type {
  ConditionDraft,
  RuleDraft,
} from "@/features/rules/domain/rule-draft";
import { CONDITION_GROUPS } from "@/features/rules/domain/summarize-rule";
import type { EventKind } from "@/shared/domain/dokploy-event";
import { fieldsAvailableFor } from "@/shared/domain/match-rule";

const ENVIRONMENT_LEARNING =
  "Le nom de l’environnement est connu seulement après un premier déploiement réussi dans cet environnement.";
const ENVIRONMENT_WARNING =
  "Dokploy n’indique l’environnement que pour les déploiements. Avec cette condition, les autres événements choisis ne partiront pas.";
const SIZE_WARNING =
  "Dokploy n’indique la taille que pour ses propres sauvegardes. Avec cette condition, les autres événements choisis ne partiront pas.";

function eligibleKinds(
  event: RuleDraft["events"][number],
): readonly EventKind[] {
  switch (event) {
    case "back_to_normal":
      return [
        "deployment_success",
        "database_backup_success",
        "volume_backup_success",
        "dokploy_backup_success",
      ];
    case "repeated_failures":
      return [
        "deployment_failure",
        "database_backup_failure",
        "volume_backup_failure",
        "dokploy_backup_failure",
      ];
    default:
      return [event];
  }
}

function warningFor(field: ConditionDraft["field"]): string {
  if (field === "environment") {
    return ENVIRONMENT_WARNING;
  }
  if (field === "backupSize") {
    return SIZE_WARNING;
  }
  const label = CONDITION_GROUPS.flatMap(({ fields }) =>
    Object.entries(fields),
  ).find(([key]) => key === field)?.[1];
  return `Dokploy ne fournit pas toujours le critère « ${label} » pour les événements choisis. Avec cette condition, les messages sans cette information ne partiront pas.`;
}

/** Describes the unavailable fields for a condition and the environment learning delay. */
export function conditionWarnings(params: {
  field: ConditionDraft["field"];
  events: RuleDraft["events"];
}): string[] {
  const { field, events } = params;
  const absent = events.some((event) =>
    eligibleKinds(event).some(
      (kind) => !fieldsAvailableFor(kind).includes(field),
    ),
  );
  const warnings = absent ? [warningFor(field)] : [];
  if (field === "environment") {
    warnings.push(ENVIRONMENT_LEARNING);
  }
  return warnings;
}
