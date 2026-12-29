import { expect, it } from "vitest";
import { GetRuleEditor } from "@/features/rules/application/get-rule-editor.use-case";
import { newRuleDraft } from "@/features/rules/domain/rule-draft";
import { InMemoryRuleRepository } from "@/features/rules/infrastructure/in-memory-rule.repository";

it("loads saved editor data alongside referenced choices and rejects missing ids", () => {
  const reader = new InMemoryRuleRepository();
  reader.destinations.add(1);
  const rule = { ...newRuleDraft(["1"]), name: "Deploy", conditions: [] };
  const id = reader.save({ rule, now: 0 });
  const useCase = new GetRuleEditor({
    reader,
    clock: { now: () => 0 },
    toDate: (timestamp) => new Date(timestamp),
    timeZone: "UTC",
  });
  expect(useCase.execute({ id })).toEqual({
    saved: { id, rule },
    destinations: [{ id: 1, name: "destination-1" }],
    people: [],
    choices: { projects: [], environments: [] },
    recent: [],
    samples: [],
    now: new Date(0),
    timeZone: "UTC",
  });
  expect(useCase.execute({}).saved).toBeNull();
  expect(() => useCase.execute({ id: 2 })).toThrow(
    expect.objectContaining({ code: "rule_not_found" }),
  );
});
