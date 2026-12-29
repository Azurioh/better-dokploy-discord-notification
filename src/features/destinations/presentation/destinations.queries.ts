import { queryOptions } from "@tanstack/react-query";
import { listDestinations } from "@/features/destinations/presentation/destinations.functions";

/** Supplies the public destination list query. */
export const destinationsQuery = queryOptions({
  queryKey: ["destinations"],
  queryFn: () => listDestinations(),
});
