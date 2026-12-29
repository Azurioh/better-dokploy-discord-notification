/** The persisted parts of an intake credential. */
export type IntakeCredential = { hash: string; encrypted: string };

/** The address configuration and the latest test for that address. */
export type IntakeConnection = { encrypted: string; lastTestAt: number | null };

/** A raw delivery and the metadata recorded at intake. */
export type ReceivedMessage = {
  rawBody: string;
  receivedAt: number;
  isTest: boolean;
};

/** Persists incoming deliveries and the singleton intake configuration. */
export interface IntakeRepository {
  getHash(): string;
  getConnection(): IntakeConnection;
  store(params: {
    message: ReceivedMessage;
    acceptsHash: (hash: string) => boolean;
  }): boolean;
  replace(credential: IntakeCredential): void;
}

/** Opens a stored credential, returning null when it cannot be decrypted. */
export type OpenIntakeSecret = (encrypted: string) => string | null;
