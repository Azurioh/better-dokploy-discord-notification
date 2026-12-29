import { describe, expect, it } from "vitest";
import { GetMessageDetail } from "@/features/activity/application/get-message-detail.use-case";
import { MessageNotFoundError } from "@/features/activity/domain/errors";
import { InMemoryActivityReader } from "@/features/activity/infrastructure/in-memory-activity.reader";

const event = {
  id: 1,
  kind: "test",
  project: null,
  application: null,
  environment: null,
  receivedAt: 8,
  processed: true,
};

describe("get message detail", () => {
  const detail = new GetMessageDetail({
    reader: new InMemoryActivityReader([
      { event, deliveries: [], people: [], original: { kind: "unavailable" } },
    ]),
    clock: { now: () => 10 },
    timeZone: "Europe/Paris",
  });

  it("preserves the original and supplies the time context", () => {
    expect(detail.execute(1)).toEqual({
      event,
      deliveries: [],
      people: [],
      original: { kind: "unavailable" },
      now: 10,
      timeZone: "Europe/Paris",
    });
  });

  it("uses a stable typed error for a missing ID", () => {
    expect(() => detail.execute(2)).toThrow(MessageNotFoundError);
  });
});
