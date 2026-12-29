import { createFileRoute } from "@tanstack/react-router";
import { listPeople } from "@/features/people/presentation/people.functions";
import { PeoplePage } from "@/features/people/presentation/people-page";
import { usePeople } from "@/features/people/presentation/use-people";

/** Opens the authenticated people and roles screen. */
export const Route = createFileRoute("/_app/personnes")({
  component: PeopleScreen,
  loader: () => listPeople().catch(() => undefined),
  head: () => ({ meta: [{ title: "Personnes et rôles" }] }),
});

function PeopleScreen() {
  const model = usePeople(Route.useLoaderData());
  return <PeoplePage model={model} />;
}
