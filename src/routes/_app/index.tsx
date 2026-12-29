import { createFileRoute } from "@tanstack/react-router";
import { listActivity } from "@/features/activity/presentation/activity.functions";
import { parseActivitySearch } from "@/features/activity/presentation/activity.search";
import { ActivityPage } from "@/features/activity/presentation/activity-page";
import { useActivity } from "@/features/activity/presentation/use-activity";

/** Opens the authenticated activity feed. */
export const Route = createFileRoute("/_app/")({
  validateSearch: parseActivitySearch,
  loaderDeps: ({ search }) => ({ failuresOnly: search.filtre === "echecs" }),
  loader: ({ deps }) =>
    listActivity({ data: { ...deps, before: null } }).catch(() => undefined),
  component: ActivityScreen,
  head: () => ({ meta: [{ title: "Activité" }] }),
});

function ActivityScreen() {
  const { failuresOnly } = Route.useLoaderDeps();
  const initial = Route.useLoaderData();
  const model = useActivity({ failuresOnly, initial });
  return <ActivityPage model={model} failuresOnly={failuresOnly} />;
}
