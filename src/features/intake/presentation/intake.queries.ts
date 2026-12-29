import { queryOptions } from "@tanstack/react-query";
import { getConnection } from "@/features/intake/presentation/intake.functions";

const TEST_POLL_INTERVAL_MS = 5_000;

/** Supplies the masked connection query and polls while a test is pending. */
export const connectionQuery = queryOptions({
  queryKey: ["intake-connection"],
  queryFn: () => getConnection(),
  refetchInterval: (query) =>
    query.state.data?.lastTestAt == null ? TEST_POLL_INTERVAL_MS : false,
  refetchIntervalInBackground: false,
});
