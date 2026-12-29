import { expect, it } from "vitest";
import { SetDefaultDestination } from "@/features/rules/application/set-default-destination.use-case";
import { InMemoryRuleRepository } from "@/features/rules/infrastructure/in-memory-rule.repository";

it("sets and clears the fallback while rejecting missing destinations", () => {
  const repository = new InMemoryRuleRepository();
  repository.destinations.add(1);
  const set = new SetDefaultDestination(repository);
  set.execute({ destinationId: 1 });
  expect(() => set.execute({ destinationId: 2 })).toThrow(
    expect.objectContaining({ code: "rule_destination_not_found" }),
  );
  expect(repository.defaultDestinationId).toBe(1);
  set.execute({ destinationId: null });
  expect(repository.defaultDestinationId).toBeNull();
});
