import { expect, it } from "vitest";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { ListDestinations } from "@/features/destinations/application/list-destinations.use-case";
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

it("tests, seals, and adds a destination with a safe public summary", async () => {
  const dependencies = setup();
  const add = new AddDestination(dependencies);
  await add.execute({ name: "#alertes", address });
  expect(dependencies.gateway.inspected).toHaveLength(1);
  expect(dependencies.gateway.sent[0]?.message.content).toBe(
    "Relais est connecté à ce salon.",
  );
  expect(dependencies.repository.find(1)?.tokenEncrypted).not.toContain(
    "fake-token-for-tests",
  );
  expect(dependencies.repository.list()).toEqual([
    {
      id: 1,
      name: "#alertes",
      status: "ok",
      webhookName: "Studio",
      lastSentAt: 1_000,
      ruleCount: 0,
    },
  ]);
  await expect(add.execute({ name: "#autre", address })).rejects.toMatchObject({
    code: "destination_duplicate",
    context: { name: "#alertes" },
  });
  expect(dependencies.gateway.inspected).toHaveLength(1);
});

it("masks addresses in the destination summary, including stored webhook labels", () => {
  const { repository } = setup();
  repository.add({
    name: "Alertes /api/webhooks/dokploy/fake-intake-token",
    webhookName: `Salon ${address}`,
    webhookId: "100000000000000001",
    threadId: "",
    tokenEncrypted: "fake-ciphertext",
    status: "ok",
    lastSentAt: null,
    createdAt: 1,
  });
  const list = new ListDestinations({ repository, timeZone: "Europe/Paris" });
  expect(list.execute().destinations[0]).toMatchObject({
    name: "Alertes ••••••••",
    webhookName: "Salon ••••••••",
  });
});

it.each(["inspect", "send"])(
  "stores nothing after a failed %s",
  async (stage) => {
    const dependencies = setup();
    const refused = { status: "refused", code: "webhook_refused" } as const;
    if (stage === "inspect") {
      dependencies.gateway.inspectResult = refused;
    } else {
      dependencies.gateway.sendResult = refused;
    }
    await expect(
      new AddDestination(dependencies).execute({ name: "#alertes", address }),
    ).rejects.toMatchObject({ code: "webhook_refused" });
    expect(dependencies.repository.list()).toEqual([]);
  },
);

it.each([
  "http://discord.com/api/webhooks/100000000000000001/fake-token-for-tests",
  "https://example.com/api/webhooks/100000000000000001/fake-token-for-tests",
  "https://discord.com.evil.example/api/webhooks/100000000000000001/fake-token-for-tests",
  "https://discord.com@evil.example/api/webhooks/100000000000000001/fake-token-for-tests",
  "https://discord.com:443/api/webhooks/100000000000000001/fake-token-for-tests",
  "https://127.0.0.1/api/webhooks/100000000000000001/fake-token-for-tests",
  "https://discord.com/api/webhooks/100000000000000001/fake-token%2Ffor-tests",
  "https://discord.com/extra/../api/webhooks/100000000000000001/fake-token-for-tests",
  "https://discord.com/api/webhooks/100000000000000001/fake-token-for-tests?wait=true",
])("rejects a malformed URL before any Discord operations", async (address) => {
  const dependencies = setup();
  await expect(
    new AddDestination(dependencies).execute({ name: "#alertes", address }),
  ).rejects.toThrow();
  expect(dependencies.gateway.inspected).toEqual([]);
  expect(dependencies.gateway.sent).toEqual([]);
});
