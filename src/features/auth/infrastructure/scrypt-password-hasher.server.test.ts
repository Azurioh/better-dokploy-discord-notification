import { expect, it } from "vitest";
import { scryptPasswordHasher } from "@/features/auth/infrastructure/scrypt-password-hasher.server";

it("stores parameters with freshly salted hashes and verifies the password", async () => {
  const password = "fake-password-for-scrypt";
  const [hash, repeated] = await Promise.all([
    scryptPasswordHasher.hash(password),
    scryptPasswordHasher.hash(password),
  ]);
  expect(hash).toMatch(
    /^scrypt\$65536\$8\$2\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/,
  );
  expect(hash).not.toBe(repeated);
  await expect(scryptPasswordHasher.verify({ password, hash })).resolves.toBe(
    true,
  );
  await expect(
    scryptPasswordHasher.verify({ password: "fake-wrong-password", hash }),
  ).resolves.toBe(false);
  await expect(
    scryptPasswordHasher.verify({ password, hash: "invalid" }),
  ).resolves.toBe(false);
});
