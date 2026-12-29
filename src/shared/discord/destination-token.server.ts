import { destinationPurpose } from "@/shared/discord/destination-purpose";
import { hashToken } from "@/shared/providers/random.server";
import { SecretDecryptionError } from "@/shared/security/secret-box.server";

type Credential = {
  webhookId: string;
  threadId: string;
  tokenEncrypted: string;
};

type OpenSecret = (input: { value: string; purpose: string }) => string;

/** Opens a stored webhook token, accounting for an unavailable encryption key. */
export function readDestinationToken(input: {
  credential: Credential;
  decrypt: OpenSecret;
}): string | null {
  const { credential, decrypt } = input;
  try {
    return decrypt({
      value: credential.tokenEncrypted,
      purpose: destinationPurpose(credential),
    });
  } catch (error) {
    if (error instanceof SecretDecryptionError) {
      return null;
    }
    throw error;
  }
}

/** Identifies identical webhook tokens even when their sealed representations differ. */
export function identifyDestinationToken(input: {
  credential: Credential;
  decrypt: OpenSecret;
}): string | null {
  const token = readDestinationToken(input);
  return token === null ? null : hashToken(token);
}
