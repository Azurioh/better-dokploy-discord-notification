import { queryOptions } from "@tanstack/react-query";
import { listPeople } from "@/features/people/presentation/people.functions";

/** Supplies the query for people and roles. */
export const peopleQuery = queryOptions({
  queryKey: ["people"],
  queryFn: () => listPeople(),
});
