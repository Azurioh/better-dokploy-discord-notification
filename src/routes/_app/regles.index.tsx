import { createFileRoute } from "@tanstack/react-router";
import { listRules } from "@/features/rules/presentation/rules.functions";
import { RulesPage } from "@/features/rules/presentation/rules-page";
import { useRuleList } from "@/features/rules/presentation/use-rule-list";

/** Opens the authenticated rule list. */
export const Route = createFileRoute("/_app/regles/")({
  component: RulesScreen,
  loader: () => listRules().catch(() => undefined),
  head: () => ({ meta: [{ title: "Règles" }] }),
});

function RulesScreen() {
  const model = useRuleList(Route.useLoaderData());
  return <RulesPage model={model} />;
}
