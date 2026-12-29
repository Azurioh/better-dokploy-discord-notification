import { expect, it } from "vitest";
import { ResendDelivery } from "@/features/relay/application/resend-delivery.use-case";
import { InMemoryDeliveryRepository } from "@/features/relay/infrastructure/in-memory-relay.repositories";

it("reuses the payload once after the owner replaces a refused address", () => {
  const repository = new InMemoryDeliveryRepository();
  const claim = {
    id: 1,
    destinationId: 1,
    webhookId: "100000000000000001",
    threadId: "",
    tokenEncrypted: "sealed",
    leaseUntil: 60_000,
    createdAt: 0,
    attempts: 3,
    payload: "{}",
  };
  repository.finish({
    claim,
    result: { status: "failed", code: "webhook_refused", refused: true },
    now: 10,
    maxRateLimitAgeMs: 100,
  });
  const resend = new ResendDelivery({ repository, clock: { now: () => 20 } });
  expect(() => resend.execute({ id: 1 })).toThrow(
    expect.objectContaining({ code: "webhook_refused" }),
  );
  repository.refused.delete(1);
  resend.execute({ id: 1 });
  expect(() => resend.execute({ id: 1 })).toThrow(
    expect.objectContaining({ code: "delivery_not_failed" }),
  );
  expect(repository.pending).toEqual([{ ...claim, attempts: 0 }]);
});
