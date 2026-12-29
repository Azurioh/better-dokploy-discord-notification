import { queryOptions } from "@tanstack/react-query";
import {
  getRuleEditor,
  listRules,
} from "@/features/rules/presentation/rules.functions";

/** Returns the shared query for the rules list. */
export const rulesQuery = queryOptions({
  queryKey: ["rules"],
  queryFn: () => listRules(),
});

/** Returns the history and configuration query for a given editor. */
export function ruleEditorQuery(id: number | undefined) {
  return queryOptions({
    queryKey: ["rule-editor", id ?? "new"],
    queryFn: () => getRuleEditor({ data: { id } }),
  });
}
