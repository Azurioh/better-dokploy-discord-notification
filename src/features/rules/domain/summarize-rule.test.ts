import { expect, it } from "vitest";
import { newRuleDraft } from "@/features/rules/domain/rule-draft";
import { summarizeRule } from "@/features/rules/domain/summarize-rule";

it("writes concise summaries for an environment, failures and recovery", () => {
  const rule = { ...newRuleDraft(["1"]), name: "Deploy", conditions: [] };
  expect(
    summarizeRule({
      ...rule,
      conditions: [
        { field: "environment", operator: "is", value: "Production" },
      ],
    }),
  ).toBe("Déploiement échoué, si l’environnement est Production");
  expect(
    summarizeRule({
      ...rule,
      events: [
        "database_backup_failure",
        "volume_backup_failure",
        "dokploy_backup_failure",
        "late_backup",
      ],
    }),
  ).toBe("Toute sauvegarde échouée ou en retard");
  expect(summarizeRule({ ...rule, events: ["back_to_normal"] })).toBe(
    "Première réussite après un échec, dans tous les projets",
  );
});
