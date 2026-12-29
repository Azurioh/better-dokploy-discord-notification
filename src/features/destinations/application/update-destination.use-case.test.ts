import { expect, it } from "vitest";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { TestDestination } from "@/features/destinations/application/test-destination.use-case";
import { UpdateDestination } from "@/features/destinations/application/update-destination.use-case";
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

const replacement =
  "https://discord.com/api/webhooks/100000000000000002/fake-replacement-token";

it("keeps the existing address when renaming and validates replacements", async () => {
  const dependencies = setup();
  const { gateway, repository } = dependencies;
  await new AddDestination(dependencies).execute({ name: "#alertes", address });
  const update = new UpdateDestination(dependencies);
  const original = repository.find(1)?.tokenEncrypted;
  await update.execute({ id: 1, name: "#incidents", address: "" });
  expect(repository.find(1)).toMatchObject({
    name: "#incidents",
    tokenEncrypted: original,
  });
  expect(gateway.sent).toHaveLength(1);

  gateway.sendResult = { status: "refused", code: "webhook_refused" };
  await new TestDestination(dependencies).execute({ id: 1 });
  await expect(
    update.execute({ id: 1, name: "#incidents", address: replacement }),
  ).rejects.toMatchObject({ code: "webhook_refused" });
  expect(repository.find(1)).toMatchObject({
    status: "refused",
    tokenEncrypted: original,
  });

  gateway.sendResult = {
    status: "sent",
    discordMessageId: "100000000000000009",
    resumeAfterMs: null,
  };
  await update.execute({ id: 1, name: "#incidents", address: replacement });
  expect(repository.find(1)).toMatchObject({
    status: "ok",
    webhookId: "100000000000000002",
  });
  expect(repository.find(1)?.tokenEncrypted).not.toBe(original);
});
