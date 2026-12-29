import { expect, it } from "vitest";
import { DeliverDue } from "@/features/relay/application/deliver-due.use-case";
import { InMemoryDeliveryRepository } from "@/features/relay/infrastructure/in-memory-relay.repositories";
import { buildDefaultMessage } from "@/shared/discord/build-message";
import { InMemoryDiscordGateway } from "@/shared/discord/in-memory-discord-gateway";
import { eventFixture } from "@/shared/testing/event-builder";

it("records unknown confirmation as uncertain and cannot send an unreadable address", async () => {
  const repository = new InMemoryDeliveryRepository();
  const gateway = new InMemoryDiscordGateway();
  const configuration = {
    repository,
    gateway,
    clock: { now: () => 10 },
    random: () => 0,
  };
  const claim = {
    id: 1,
    destinationId: 1,
    webhookId: "100000000000000001",
    threadId: "",
    tokenEncrypted: "sealed",
    leaseUntil: 60_000,
    createdAt: 0,
    attempts: 0,
    payload: JSON.stringify(
      buildDefaultMessage({ event: eventFixture(), timeZone: "UTC" }),
    ),
  };
  repository.pending.push(claim);
  const unreadable = new DeliverDue({
    ...configuration,
    openAddress: () => null,
  });
  await unreadable.execute(() => true);
  expect(repository.finished[0]?.result).toEqual({
    status: "failed",
    code: "address_unreadable",
  });
  expect(gateway.sent).toHaveLength(0);
  gateway.sendResult = { status: "uncertain", code: "delivery_uncertain" };
  repository.pending.push({ ...claim, id: 2 });
  const readable = new DeliverDue({
    ...configuration,
    openAddress: () => ({
      webhookId: claim.webhookId,
      token: "fake-token-for-tests",
      threadId: null,
    }),
  });
  await readable.execute(() => true);
  expect(repository.finished[1]?.result).toMatchObject({
    status: "failed",
    code: "uncertain",
  });
  expect(gateway.sent).toHaveLength(1);
});
