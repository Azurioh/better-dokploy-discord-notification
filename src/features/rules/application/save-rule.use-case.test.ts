import { describe, expect, it } from "vitest";
import { SaveRule } from "@/features/rules/application/save-rule.use-case";
import { InMemoryRuleRepository } from "@/features/rules/infrastructure/in-memory-rule.repository";
import type { Rule } from "@/shared/domain/rule";

const rule: Rule = {
  name: " Deploy ",
  active: true,
  events: ["deployment_success"],
  conditions: [],
  destinationIds: ["1", "1"],
  personIds: ["2"],
  mentionHere: false,
  mentionEveryone: false,
  contentTemplate: "",
  titleTemplate: "",
  keepDetails: true,
};

describe("save rule", () => {
  it("validates and normalizes rules before changing storage", () => {
    const repository = new InMemoryRuleRepository();
    repository.destinations.add(1);
    repository.people.add(2);
    const save = new SaveRule({ repository, clock: { now: () => 10 } });
    expect(() => save.execute({ rule: { ...rule, events: [] } })).toThrow(
      expect.objectContaining({ code: "rule_invalid" }),
    );
    expect(() =>
      save.execute({ rule: { ...rule, destinationIds: ["3"] } }),
    ).toThrow(expect.objectContaining({ code: "rule_destination_not_found" }));
    expect(() => save.execute({ rule: { ...rule, personIds: ["3"] } })).toThrow(
      expect.objectContaining({ code: "rule_person_not_found" }),
    );
    expect(repository.rules.size).toBe(0);
    const id = save.execute({ rule });
    expect(repository.rules.get(id)).toMatchObject({
      name: "Deploy",
      destinationIds: ["1"],
    });
  });
});
