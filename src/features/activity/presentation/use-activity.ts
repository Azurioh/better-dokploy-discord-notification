import { useInfiniteQuery } from "@tanstack/react-query";
import type { listActivity } from "@/features/activity/presentation/activity.functions";
import { activityQuery } from "@/features/activity/presentation/activity.queries";

/** Supplies the list with loaded pages and independent loading states. */
export function useActivity(input: {
  failuresOnly: boolean;
  initial: Awaited<ReturnType<typeof listActivity>> | undefined;
}) {
  const { failuresOnly, initial } = input;
  return useInfiniteQuery({
    ...activityQuery(failuresOnly),
    initialData: initial ? { pages: [initial], pageParams: [null] } : undefined,
  });
}
