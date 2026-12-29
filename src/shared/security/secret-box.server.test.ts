import { expect, it } from "vitest";
import {
  createSecretBox,
  SecretDecryptionError,
} from "@/shared/security/secret-box.server";

it("uses fresh IVs and verifies the key and purpose when opening a secret", () => {
  const box = createSecretBox("fake-secret-box-configuration-key");
  const input = { value: "fake-plaintext-🎉", purpose: "test-intake" };
  const encrypted = box.encrypt(input);
  expect(encrypted).toMatch(/^v1\.[A-Za-z0-9_-]{16}\./);
  expect(encrypted).not.toContain(input.value);
  expect(box.encrypt(input)).not.toBe(encrypted);
  expect(box.decrypt({ ...input, value: encrypted })).toBe(input.value);
  expect(() =>
    box.decrypt({ value: encrypted, purpose: "test-webhook" }),
  ).toThrow(SecretDecryptionError);
  expect(() =>
    createSecretBox("wrong-fake-secret-box-key").decrypt({
      ...input,
      value: encrypted,
    }),
  ).toThrow(SecretDecryptionError);
  expect(() => box.decrypt({ ...input, value: "v2.invalid" })).toThrow(
    SecretDecryptionError,
  );
});
