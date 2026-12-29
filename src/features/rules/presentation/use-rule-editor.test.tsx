import { expect, it } from "vitest";
import { newRuleDraft } from "@/features/rules/domain/rule-draft";
import { validateRuleFields } from "@/features/rules/presentation/use-rule-editor";

it("assigns save validation to the inputs that need attention", () => {
  expect(
    validateRuleFields({
      ...newRuleDraft([]),
      events: [],
      conditions: [
        { field: "backupSize", operator: "above", value: "invalide" },
      ],
    }),
  ).toEqual({
    name: "Saisis un nom de 1 à 80 caractères.",
    events: "Choisis au moins un événement.",
    destinationIds: "Choisis au moins un salon.",
    "condition-0": "Saisis une taille, par exemple 500 Mo.",
  });
});
