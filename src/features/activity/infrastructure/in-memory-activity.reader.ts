import type {
  ActivityDetail,
  ActivityReader,
  ActivitySelection,
} from "@/features/activity/application/ports";

/** Serves deterministic activity history in use case tests. */
export class InMemoryActivityReader implements ActivityReader {
  constructor(
    private readonly messages: readonly (ActivityDetail & {
      failures?: readonly { channel: string; failedAt: number }[];
    })[],
  ) {}

  /** Filters and pages messages by ID. */
  list({ before, failuresOnly, limit }: ActivitySelection) {
    return this.messages
      .map(({ event, deliveries }) => ({
        ...event,
        counts: {
          sent: deliveries.filter(({ status }) => status === "sent").length,
          sentChannels: new Set(
            deliveries
              .filter(({ status }) => status === "sent")
              .map(({ channel }) => channel),
          ).size,
          failed: deliveries.filter(({ status }) => status === "failed").length,
          pending: deliveries.filter(
            ({ status }) => status === "pending" || status === "sending",
          ).length,
        },
      }))
      .filter(
        ({ id, counts }) =>
          (before === null || id < before) &&
          (!failuresOnly || counts.failed > 0),
      )
      .sort((a, b) => b.id - a.id)
      .slice(0, limit);
  }

  /** Counts the seeded recent failures. */
  recentFailures(since: number) {
    const failures = this.messages.flatMap(({ event, failures = [] }) =>
      failures
        .filter(({ failedAt }) => failedAt >= since)
        .map((failure) => ({
          ...failure,
          messageId: event.id,
          retrying: false,
        })),
    );
    if (failures.length === 1) {
      return { count: 1 as const, single: failures[0] };
    }
    return { count: failures.length, single: null };
  }

  /** Finds the seeded detail without changing its state. */
  findMessage(id: number) {
    const message = this.messages.find(({ event }) => event.id === id);
    if (!message) {
      return null;
    }
    const { event, original, deliveries, people } = message;
    return { event, original, deliveries, people };
  }
}
