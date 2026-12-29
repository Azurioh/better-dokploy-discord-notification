import type { Rule } from "@/shared/domain/rule";

/** Transactional operations for owner-managed rules and fallback routing. */
export interface RuleRepository {
  save(input: { id?: number; rule: Rule; now: number }): number;
  delete(id: number): void;
  setActive(input: { id: number; active: boolean; now: number }): void;
  setDefaultDestination(destinationId: number | null): void;
}
