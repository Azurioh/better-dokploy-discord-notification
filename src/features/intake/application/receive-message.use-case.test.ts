import { expect, it } from "vitest";
import { ReceiveMessage } from "@/features/intake/application/receive-message.use-case";
import { InMemoryIntakeRepository } from "@/features/intake/infrastructure/in-memory-intake.repository";
import { DOKPLOY_PAYLOADS } from "@/shared/testing/dokploy-payloads";

const SECRET = "fake-correct-token";
const NOW = 123;

function fixture() {
  const repository = new InMemoryIntakeRepository({
    hash: SECRET,
    encrypted: "fake-encrypted",
    lastTestAt: null,
  });
  const receiver = new ReceiveMessage({
    repository,
    clock: { now: () => NOW },
    digest: (value) => value,
    matches: ({ expected, actual }) => expected === actual,
  });
  return { repository, receiver };
}

it("stores the input verbatim and records only native Dokploy tests", async () => {
  const { repository, receiver } = fixture();
  for (const body of [
    "",
    "not even JSON",
    "{no",
    ...Object.values(DOKPLOY_PAYLOADS).map((value) =>
      JSON.stringify(value, null, 2),
    ),
  ]) {
    expect(
      await receiver.execute({ secret: SECRET, readBody: async () => body }),
    ).toBe(true);
    expect(repository.received.at(-1)?.rawBody).toBe(body);
  }
  expect(repository.getConnection().lastTestAt).toBe(NOW);
});

it("rejects a wrong secret without reading and a rotated secret after reading", async () => {
  const { repository, receiver } = fixture();
  let read = false;
  expect(
    await receiver.execute({
      secret: "fake-wrong",
      readBody: async () => {
        read = true;
        return "ignored";
      },
    }),
  ).toBe(false);
  expect(read).toBe(false);
  expect(
    await receiver.execute({
      secret: SECRET,
      readBody: async () => {
        repository.replace({
          hash: "fake-new-token",
          encrypted: "fake-new-encrypted",
        });
        return "too late";
      },
    }),
  ).toBe(false);
  expect(repository.received).toEqual([]);
});
