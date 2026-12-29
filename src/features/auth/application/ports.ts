/** A persisted session with an opaque digest in place of its token. */
export type Session = Readonly<{
  tokenHash: string;
  createdAt: number;
  expiresAt: number;
}>;

/** The result of reserving a password verification under a write lock. */
export type LoginReservation =
  { id: number; passwordHash: string } | { minutes: number };

/** Persistence operations required for authentication and password rotation. */
export interface AuthRepository {
  reserveLogin(params: { clientKey: string; now: number }): LoginReservation;
  completeLogin(params: {
    id: number;
    passwordHash: string;
    session: Session;
    previousTokenHash?: string;
  }): boolean;
  findSession(tokenHash: string): Session | null;
  deleteSession(tokenHash: string): void;
  findPasswordHash(): string | null;
  rotatePassword(params: {
    previousHash: string;
    passwordHash: string;
  }): boolean;
}

/** Asynchronous hashing and verification for the owner password. */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(params: { password: string; hash: string }): Promise<boolean>;
}

/** Operations for generating and storing opaque session credentials. */
export interface SessionTokens {
  create(): string;
  digest(token: string): string;
}
