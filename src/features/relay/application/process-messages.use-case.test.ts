import { expect, it, vi } from "vitest";
import { ProcessMessages } from "@/features/relay/application/process-messages.use-case";
import * as situations from "@/features/relay/domain/situations";
import { InMemoryMessageRepository } from "@/features/relay/infrastructure/in-memory-relay.repositories";
import { DOKPLOY_PAYLOADS } from "@/shared/testing/dokploy-payloads";

it("normalizes malformed and test notifications without blocking a later deployment", () => {
  const repository = new InMemoryMessageRepository(new Date(0));
  repository.defaultDestination = { id: 1, name: "Deploys" };
  const processor = new ProcessMessages({
    repository,
    timeZone: "UTC",
    clock: { now: () => 10 },
    toDate: (timestamp) => new Date(timestamp),
  });
  const fixtures = [
    "{",
    JSON.stringify(DOKPLOY_PAYLOADS.test),
    JSON.stringify(DOKPLOY_PAYLOADS.deployment_success),
  ];
  for (const [id, rawBody] of fixtures.entries()) {
    repository.waiting.push({ id: id + 1, rawBody, receivedAt: id });
  }
  processor.execute();
  expect(
    repository.completed.map(({ event, deliveries }) => [
      event.kind,
      deliveries.length,
    ]),
  ).toEqual([
    ["unknown", 1],
    ["test", 0],
    ["deployment_success", 1],
  ]);
});

it("routes a message whose evaluation throws as unknown and continues", () => {
  const evaluate = vi.spyOn(situations, "detectSituations");
  evaluate.mockImplementationOnce(() => {
    throw new TypeError("Invalid message");
  });
  try {
    const repository = new InMemoryMessageRepository(new Date(0));
    repository.defaultDestination = { id: 1, name: "Deploys" };
    const processor = new ProcessMessages({
      repository,
      timeZone: "UTC",
      clock: { now: () => 10 },
      toDate: (timestamp) => new Date(timestamp),
    });
    const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.deployment_success);
    repository.waiting.push(
      { id: 1, rawBody, receivedAt: 0 },
      { id: 2, rawBody, receivedAt: 1 },
    );
    processor.execute();
    expect(
      repository.completed.map(({ event, deliveries }) => [
        event.kind,
        deliveries.length,
      ]),
    ).toEqual([
      ["unknown", 1],
      ["deployment_success", 1],
    ]);
  } finally {
    evaluate.mockRestore();
  }
});
