import { createFileRoute } from "@tanstack/react-router";
import { RuleEditorScreen } from "@/features/rules/presentation/rule-editor-page";
import { getRuleEditor } from "@/features/rules/presentation/rules.functions";

/** Opens the authenticated editor for a new rule. */
export const Route = createFileRoute("/_app/regles/nouvelle")({
  loader: () => getRuleEditor({ data: {} }).catch(() => undefined),
  component: NewRuleScreen,
  head: () => ({ meta: [{ title: "Nouvelle règle" }] }),
});

function NewRuleScreen() {
  return <RuleEditorScreen initial={Route.useLoaderData()} />;
}
