import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import {
  getMessageDetail,
  listActivity,
} from "@/features/activity/presentation/activity.functions";

const ACTIVITY_REFRESH_MS = 10_000;
const DELIVERY_REFRESH_MS = 2_000;

/** Provides the list’s cursor and visibility-aware refresh policy. */
export function activityQuery(failuresOnly: boolean) {
  return infiniteQueryOptions({
    queryKey: ["activity", failuresOnly],
    queryFn: ({ pageParam }: { pageParam: number | null }) =>
      listActivity({ data: { failuresOnly, before: pageParam } }),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchInterval: ACTIVITY_REFRESH_MS,
    staleTime: ACTIVITY_REFRESH_MS,
  });
}

/** Refreshes the detail while the relay has work pending for this message. */
export function messageDetailQuery(id: number) {
  return queryOptions({
    queryKey: ["message-detail", id],
    queryFn: () => getMessageDetail({ data: { id } }),
    refetchInterval: ({ state }) => {
      const detail = state.data;
      if (
        detail &&
        (!detail.event.processed ||
          detail.deliveries.some(
            ({ status }) => status === "pending" || status === "sending",
          ))
      ) {
        return DELIVERY_REFRESH_MS;
      }
      return false;
    },
  });
}
