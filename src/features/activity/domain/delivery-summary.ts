/** Delivery counters for a received message. */
export type DeliveryCounts = {
  sent: number;
  sentChannels: number;
  failed: number;
  pending: number;
};

/** The result shown in the activity list. */
export type DeliverySummary =
  | { kind: "test" | "pending" | "unmatched" }
  | { kind: "sent"; channels: number }
  | { kind: "failed"; sent: number; total: number };

/** Summarizes dispatch independently of whether the Dokploy event succeeded. */
export function summarizeDelivery(input: {
  kind: string;
  processed: boolean;
  counts: DeliveryCounts;
}): DeliverySummary {
  const { sent, sentChannels, failed, pending } = input.counts;
  if (input.kind === "test") {
    return { kind: "test" };
  }
  if (failed > 0) {
    return { kind: "failed", sent, total: sent + failed + pending };
  }
  if (!input.processed || pending > 0) {
    return { kind: "pending" };
  }
  if (sent > 0) {
    return { kind: "sent", channels: sentChannels };
  }
  return { kind: "unmatched" };
}
