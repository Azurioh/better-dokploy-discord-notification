import { expect, it } from "vitest";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { TestDestination } from "@/features/destinations/application/test-destination.use-case";
import { InMemoryDestinationRepository } from "@/features/destinations/infrastructure/in-memory-destination.repository";
import { InMemoryDiscordGateway } from "@/shared/discord/in-memory-discord-gateway";
import { createSecretBox } from "@/shared/security/secret-box.server";

const address =
  "https://discord.com/api/webhooks/100000000000000001/fake-token-for-tests";

function setup() {
  const repository = new InMemoryDestinationRepository();
  const gateway = new InMemoryDiscordGateway();
  const secrets = createSecretBox("fake-destination-test-secret");
  const clock = { now: () => 1_000 };
  return { repository, gateway, secrets, clock };
}

it("records confirmed sends and reports rate limits without retrying", async () => {
  const dependencies = setup();
  let time = 2_000;
  const { repository, gateway } = dependencies;
  await new AddDestination(dependencies).execute({ name: "#alertes", address });
  const test = new TestDestination({
    ...dependencies,
    clock: { now: () => time },
  });
  gateway.sendResult = {
    status: "rate_limited",
    retryAfterMs: 1_000,
    global: false,
  };
  await expect(test.execute({ id: 1 })).resolves.toEqual({
    status: "failed",
    code: "rate_limited",
  });
  expect(gateway.sent).toHaveLength(2);
  time = 3_000;
  gateway.sendResult = {
    status: "sent",
    discordMessageId: "100000000000000008",
    resumeAfterMs: 500,
  };
  await expect(test.execute({ id: 1 })).resolves.toEqual({ status: "sent" });
  expect(repository.find(1)).toMatchObject({
    lastSentAt: 3_000,
  });
});

it("marks a refused webhook and does not send another test to it", async () => {
  const dependencies = setup();
  await new AddDestination(dependencies).execute({ name: "#alertes", address });
  const test = new TestDestination(dependencies);
  dependencies.gateway.sendResult = {
    status: "refused",
    code: "webhook_refused",
  };
  await expect(test.execute({ id: 1 })).resolves.toEqual({
    status: "failed",
    code: "webhook_refused",
  });
  expect(dependencies.repository.find(1)?.status).toBe("refused");
  await expect(test.execute({ id: 1 })).rejects.toMatchObject({
    code: "webhook_refused",
  });
  expect(dependencies.gateway.sent).toHaveLength(2);
});
