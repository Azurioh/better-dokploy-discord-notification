import { expect, it } from "vitest";
import { conditionWarnings } from "@/features/rules/domain/condition-warnings";

it("shows a size warning for volume backups as well as an environment learning warning", () => {
  expect(
    conditionWarnings({
      field: "backupSize",
      events: ["volume_backup_failure", "dokploy_backup_success"],
    }),
  ).toEqual([
    "Dokploy n’indique la taille que pour ses propres sauvegardes. Avec cette condition, les autres événements choisis ne partiront pas.",
  ]);
  expect(
    conditionWarnings({
      field: "backupSize",
      events: ["dokploy_backup_success"],
    }),
  ).toEqual([]);
  expect(
    conditionWarnings({ field: "environment", events: ["back_to_normal"] }),
  ).toHaveLength(2);
  expect(
    conditionWarnings({ field: "environment", events: ["deployment_failure"] }),
  ).toEqual([
    "Le nom de l’environnement est connu seulement après un premier déploiement réussi dans cet environnement.",
  ]);
});
