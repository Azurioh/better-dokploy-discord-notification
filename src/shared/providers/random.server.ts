import { createHash, randomBytes } from "node:crypto";

const SECRET_BYTES = 32;
const NONCE_BYTES = 16;

/** Generates cryptographic bytes of the requested length. */
export const secureBytes = randomBytes;

/** Generates an opaque, URL-safe random secret. */
export function randomToken(): string {
  return secureBytes(SECRET_BYTES).toString("base64url");
}

/** Generates a nonce for one page render. */
export function randomNonce(): string {
  return secureBytes(NONCE_BYTES).toString("base64");
}

/** Returns the SHA-256 digest of a UTF-8 string. */
export function hashToken(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
