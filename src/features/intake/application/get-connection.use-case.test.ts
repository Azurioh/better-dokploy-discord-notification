import { describe, expect, it } from "vitest";
import { GetConnection } from "@/features/intake/application/get-connection.use-case";
import { InMemoryIntakeRepository } from "@/features/intake/infrastructure/in-memory-intake.repository";

describe("GetConnection", () => {
  const repository = new InMemoryIntakeRepository({
    hash: "test-digest",
    encrypted: "test-ciphertext",
    lastTestAt: 123,
  });

  it.each([
    ["fake-intake-secret", true],
    [null, false],
  ])(
    "returns only masked address metadata when decryption returns %s",
    (secret, canReveal) => {
      const connection = new GetConnection({
        repository,
        open: () => secret,
        origin: "https://relay.example",
        timeZone: "Europe/Paris",
        clock: { now: () => 456 },
      }).execute();

      expect(connection).toEqual({
        maskedAddress: "https://relay.example/api/webhooks/dokploy/••••••••",
        lastTestAt: 123,
        canReveal,
        timeZone: "Europe/Paris",
        now: 456,
      });
    },
  );
});
