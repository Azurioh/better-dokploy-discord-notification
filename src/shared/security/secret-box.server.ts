import { createCipheriv, createDecipheriv, hkdfSync } from "node:crypto";
import { RelayError } from "@/shared/errors/relay-error";
import { secureBytes } from "@/shared/providers/random.server";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_INFO = "relais:secret-box:v1";
const SEPARATOR = ".";

/** Signals that a stored secret could not be authenticated and opened. */
export class SecretDecryptionError extends RelayError {
  readonly code = "secret_decryption_failed";
  readonly status = 500;
}

type SecretInput = { value: string; purpose: string };

/** Creates a versioned secret box bound to purpose-specific associated data. */
export function createSecretBox(secret: string) {
  const key = Buffer.from(hkdfSync("sha256", secret, "", KEY_INFO, KEY_BYTES));

  return {
    encrypt({ value, purpose }: SecretInput): string {
      const iv = secureBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, key, iv);
      cipher.setAAD(Buffer.from(purpose));
      const ciphertext = Buffer.concat([
        cipher.update(value, "utf8"),
        cipher.final(),
      ]);
      return [
        VERSION,
        iv.toString("base64url"),
        ciphertext.toString("base64url"),
        cipher.getAuthTag().toString("base64url"),
      ].join(SEPARATOR);
    },
    decrypt({ value, purpose }: SecretInput): string {
      try {
        const [version, ivText, dataText, tagText, extra] =
          value.split(SEPARATOR);
        if (
          version !== VERSION ||
          !ivText ||
          dataText === undefined ||
          !tagText ||
          extra !== undefined
        ) {
          throw new SecretDecryptionError();
        }
        const iv = Buffer.from(ivText, "base64url");
        const tag = Buffer.from(tagText, "base64url");
        if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
          throw new SecretDecryptionError();
        }
        const decipher = createDecipheriv(ALGORITHM, key, iv, {
          authTagLength: TAG_BYTES,
        });
        decipher.setAAD(Buffer.from(purpose));
        decipher.setAuthTag(tag);
        return Buffer.concat([
          decipher.update(Buffer.from(dataText, "base64url")),
          decipher.final(),
        ]).toString("utf8");
      } catch (cause) {
        if (cause instanceof SecretDecryptionError) {
          throw cause;
        }
        throw new SecretDecryptionError(undefined, { cause });
      }
    },
  };
}
