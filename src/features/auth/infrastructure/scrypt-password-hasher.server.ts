import { scrypt, timingSafeEqual } from "node:crypto";
import type { PasswordHasher } from "@/features/auth/application/ports";
import { secureBytes } from "@/shared/providers/random.server";

const N = 2 ** 16;
const R = 8;
const P = 2;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const MAX_MEMORY = 128 * 1024 * 1024;
const PREFIX = `scrypt$${N}$${R}$${P}$`;
const ENCODING = "base64url";
let tail: Promise<unknown> = Promise.resolve();

function derive(params: { password: string; salt: Buffer }): Promise<Buffer> {
  const pending = tail.then(
    () =>
      new Promise<Buffer>((resolve, reject) => {
        scrypt(
          params.password,
          params.salt,
          KEY_BYTES,
          { N, r: R, p: P, maxmem: MAX_MEMORY },
          (error, key) => {
            if (error) {
              reject(error);
              return;
            }
            resolve(key);
          },
        );
      }),
  );
  tail = pending.catch(() => undefined);
  return pending;
}

/** Asynchronous, serialized scrypt password hashing and constant-time verification. */
export const scryptPasswordHasher: PasswordHasher = {
  async hash(password) {
    const salt = secureBytes(SALT_BYTES);
    const key = await derive({ password, salt });
    return `${PREFIX}${salt.toString(ENCODING)}$${key.toString(ENCODING)}`;
  },
  async verify({ password, hash }) {
    if (!hash.startsWith(PREFIX)) {
      return false;
    }
    const [saltText, keyText, extra] = hash.slice(PREFIX.length).split("$");
    if (!saltText || !keyText || extra !== undefined) {
      return false;
    }
    const salt = Buffer.from(saltText, ENCODING);
    const expected = Buffer.from(keyText, ENCODING);
    if (salt.length !== SALT_BYTES || expected.length !== KEY_BYTES) {
      return false;
    }
    return timingSafeEqual(await derive({ password, salt }), expected);
  },
};
