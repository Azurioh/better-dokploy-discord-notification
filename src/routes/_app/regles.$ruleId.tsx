import { createFileRoute, notFound } from "@tanstack/react-router";
import { RuleEditorScreen } from "@/features/rules/presentation/rule-editor-page";
import { getRuleEditor } from "@/features/rules/presentation/rules.functions";

const RULE_ID = /^[1-9][0-9]*$/;

/** Opens the authenticated editor for a saved rule. */
export const Route = createFileRoute("/_app/regles/$ruleId")({
  loader: async ({ params }) => {
    const id = Number(params.ruleId);
    if (!RULE_ID.test(params.ruleId) || !Number.isSafeInteger(id)) {
      throw notFound();
    }
    const initial = await getRuleEditor({ data: { id } }).catch(
      () => undefined,
    );
    return { id, initial };
  },
  component: SavedRuleScreen,
  head: () => ({ meta: [{ title: "Modifier une règle" }] }),
});

function SavedRuleScreen() {
  const { id, initial } = Route.useLoaderData();
  return <RuleEditorScreen id={id} initial={initial} />;
}
