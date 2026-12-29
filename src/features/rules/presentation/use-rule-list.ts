import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  type listRules,
  setDefaultDestination,
  toggleRule,
} from "@/features/rules/presentation/rules.functions";
import {
  ruleEditorQuery,
  rulesQuery,
} from "@/features/rules/presentation/rules.queries";

type RuleList = Awaited<ReturnType<typeof listRules>>;
type Toggle = { id: number; active: boolean };

/** Loads public rule settings and manages optimistic active-state edits. */
export function useRuleList(initialData: RuleList | undefined) {
  const client = useQueryClient();
  const query = useQuery({ ...rulesQuery, initialData });
  const [optimistic, setOptimistic] = useState<Map<number, boolean>>(new Map());
  const [errors, setErrors] = useState<Map<number, string>>(new Map());

  return {
    query,
    optimistic,
    errors,
    async toggle(input: Toggle) {
      setOptimistic((current) => new Map(current).set(input.id, input.active));
      setErrors((current) => new Map(current).set(input.id, ""));
      try {
        await toggleRule({ data: input });
        client.setQueryData(ruleEditorQuery(input.id).queryKey, (current) =>
          current?.saved
            ? {
                ...current,
                saved: {
                  ...current.saved,
                  rule: { ...current.saved.rule, active: input.active },
                },
              }
            : current,
        );
        client.setQueryData(
          rulesQuery.queryKey,
          (current) =>
            current && {
              ...current,
              rules: current.rules.map((entry) =>
                entry.id === input.id
                  ? { ...entry, rule: { ...entry.rule, active: input.active } }
                  : entry,
              ),
            },
        );
      } catch {
        setErrors((current) =>
          new Map(current).set(input.id, "La règle n’a pas changé. Réessaie."),
        );
      } finally {
        setOptimistic(
          (current) => new Map([...current].filter(([id]) => id !== input.id)),
        );
      }
    },
    async setFallback(destinationId: number | null) {
      await setDefaultDestination({ data: { destinationId } });
      client.setQueryData(
        rulesQuery.queryKey,
        (current) =>
          current && { ...current, defaultDestinationId: destinationId },
      );
    },
  };
}

/** Represents the list screen's view model. */
export type RuleListViewModel = ReturnType<typeof useRuleList>;
