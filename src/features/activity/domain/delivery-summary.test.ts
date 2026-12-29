import { describe, expect, it } from "vitest";
import { summarizeDelivery } from "@/features/activity/domain/delivery-summary";

describe("delivery summary", () => {
  it.each([
    ["test", true, 0, 0, 0, { kind: "test" }],
    ["deployment_failure", true, 0, 0, 0, { kind: "unmatched" }],
    ["deployment_failure", false, 0, 0, 0, { kind: "pending" }],
    ["deployment_success", true, 1, 0, 1, { kind: "pending" }],
    ["deployment_success", true, 2, 0, 0, { kind: "sent", channels: 1 }],
    [
      "deployment_success",
      true,
      1,
      1,
      1,
      { kind: "failed", sent: 1, total: 3 },
    ],
  ])(
    "summarizes %s (processed %s, sent %s, failed %s, pending %s)",
    (kind, processed, sent, failed, pending, expected) => {
      expect(
        summarizeDelivery({
          kind,
          processed,
          counts: { sent, sentChannels: Math.min(sent, 1), failed, pending },
        }),
      ).toEqual(expected);
    },
  );
});
