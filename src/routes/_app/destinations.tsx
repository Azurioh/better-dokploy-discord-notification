import { createFileRoute } from "@tanstack/react-router";
import { listDestinations } from "@/features/destinations/presentation/destinations.functions";
import { DestinationsPage } from "@/features/destinations/presentation/destinations-page";
import { useDestinations } from "@/features/destinations/presentation/use-destinations";

/** Opens the authenticated destinations screen. */
export const Route = createFileRoute("/_app/destinations")({
  component: DestinationScreen,
  loader: () => listDestinations().catch(() => undefined),
  head: () => ({ meta: [{ title: "Destinations" }] }),
});

function DestinationScreen() {
  const model = useDestinations(Route.useLoaderData());
  return <DestinationsPage model={model} />;
}
