import { describe, expect, it } from "vitest";
import { ReplaceIntakeAddress } from "@/features/intake/application/replace-intake-address.use-case";
import { RevealIntakeAddress } from "@/features/intake/application/reveal-intake-address.use-case";
import { IntakeAddressUnavailableError } from "@/features/intake/domain/errors";
import { InMemoryIntakeRepository } from "@/features/intake/infrastructure/in-memory-intake.repository";

describe("owner intake address", () => {
  it("replaces both credential parts and clears the previous test", () => {
    const repository = new InMemoryIntakeRepository({
      hash: "old-digest",
      encrypted: "old-ciphertext",
      lastTestAt: 123,
    });
    const newSecret = "fake-new-secret";
    new ReplaceIntakeAddress({
      repository,
      create: () => newSecret,
      digest: (secret) => `digest:${secret}`,
      seal: (secret) => `ciphertext:${secret}`,
    }).execute();

    expect(repository.getHash()).toBe(`digest:${newSecret}`);
    expect(repository.getConnection()).toEqual({
      encrypted: `ciphertext:${newSecret}`,
      lastTestAt: null,
    });

    const reveal = new RevealIntakeAddress({
      repository,
      origin: "https://relay.example",
      open: (ciphertext) => ciphertext.replace("ciphertext:", ""),
    });
    expect(reveal.execute().endsWith(`/dokploy/${newSecret}`)).toBe(true);
  });

  it("reports unreadable credentials through a safe error", () => {
    const repository = new InMemoryIntakeRepository({
      hash: "old-digest",
      encrypted: "old-ciphertext",
      lastTestAt: null,
    });
    const reveal = new RevealIntakeAddress({
      repository,
      origin: "https://relay.example",
      open: () => null,
    });
    expect(() => reveal.execute()).toThrow(IntakeAddressUnavailableError);
  });
});
