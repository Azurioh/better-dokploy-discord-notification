import { expect, it } from "vitest";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { DeleteDestination } from "@/features/destinations/application/delete-destination.use-case";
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

it("reports every blocking rule and the default destination, then deletes when unused", async () => {
  const dependencies = setup();
  const { repository } = dependencies;
  await new AddDestination(dependencies).execute({ name: "#alertes", address });
  const remove = new DeleteDestination(repository);
  repository.references.set(1, {
    rules: ["Échecs", "Sauvegardes"],
    defaultDestination: true,
  });
  expect(() => remove.execute({ id: 1 })).toThrow(
    expect.objectContaining({
      code: "destination_in_use",
      context: { rules: "Échecs, Sauvegardes", defaultDestination: true },
    }),
  );
  expect(repository.list()).toHaveLength(1);
  repository.references.clear();
  remove.execute({ id: 1 });
  expect(repository.list()).toEqual([]);
});
