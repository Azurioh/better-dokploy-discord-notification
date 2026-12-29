import { describe, expect, it } from "vitest";
import { ListActivity } from "@/features/activity/application/list-activity.use-case";
import { InMemoryActivityReader } from "@/features/activity/infrastructure/in-memory-activity.reader";

const NOW = 2 * 86_400_000;

describe("list activity", () => {
  it("uses a stable cursor and filters on delivery failures", () => {
    const reader = new InMemoryActivityReader(
      Array.from({ length: 51 }, (_, index) => ({
        event: {
          id: index + 1,
          kind: "deployment_failure",
          project: null,
          application: null,
          environment: null,
          receivedAt: NOW,
          processed: true,
        },
        deliveries: [],
        people: [],
        original: { kind: "relay" },
      })),
    );
    const list = new ListActivity({
      reader,
      clock: { now: () => NOW },
      timeZone: "UTC",
    });
    const first = list.execute({ failuresOnly: false, before: null });
    expect(first.entries).toHaveLength(50);
    expect(first.nextCursor).toBe(2);
    const rest = list.execute({
      failuresOnly: false,
      before: first.nextCursor,
    });
    expect(rest.entries.map(({ id }) => id)).toEqual([1]);
    expect(rest.nextCursor).toBeNull();
    expect(list.execute({ failuresOnly: true, before: null }).entries).toEqual(
      [],
    );
  });

  it("counts failures within the last 24 hours", () => {
    const reader = new InMemoryActivityReader([
      {
        event: {
          id: 8,
          kind: "unknown",
          project: null,
          application: null,
          environment: null,
          receivedAt: 1,
          processed: true,
        },
        deliveries: [],
        people: [],
        original: { kind: "relay" },
        failures: [
          { channel: "alerts", failedAt: NOW - 86_400_000 },
          { channel: "old", failedAt: NOW - 86_400_001 },
        ],
      },
    ]);
    const list = new ListActivity({
      reader,
      clock: { now: () => NOW },
      timeZone: "UTC",
    });
    expect(
      list.execute({ failuresOnly: false, before: null }).failures,
    ).toEqual({
      count: 1,
      single: {
        messageId: 8,
        channel: "alerts",
        failedAt: NOW - 86_400_000,
        retrying: false,
      },
    });
  });
});
