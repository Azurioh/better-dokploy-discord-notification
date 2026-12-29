import type {
  AuthRepository,
  PasswordHasher,
  SessionTokens,
} from "@/features/auth/application/ports";
import {
  LoginThrottledError,
  WrongPasswordError,
} from "@/features/auth/domain/errors";
import type { Clock } from "@/shared/providers/clock";

/** Lifetime shared by the persisted session and its cookie, in seconds. */
export const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MILLISECONDS_PER_SECOND = 1000;

type Dependencies = {
  repository: AuthRepository;
  hasher: PasswordHasher;
  tokens: SessionTokens;
  clock: Clock;
};

/** Verifies the owner password and issues a fresh session. */
export class LogIn {
  constructor(private readonly dependencies: Dependencies) {}

  async execute(params: {
    password: string;
    client: string;
    previousToken?: string;
  }): Promise<string> {
    const { repository, hasher, tokens, clock } = this.dependencies;
    const { password, client, previousToken } = params;
    const reservation = repository.reserveLogin({
      clientKey: tokens.digest(client),
      now: clock.now(),
    });
    if ("minutes" in reservation) {
      throw new LoginThrottledError(reservation.minutes);
    }
    const { id, passwordHash } = reservation;
    if (!(await hasher.verify({ password, hash: passwordHash }))) {
      throw new WrongPasswordError();
    }
    const token = tokens.create();
    const createdAt = clock.now();
    const session = {
      tokenHash: tokens.digest(token),
      createdAt,
      expiresAt: createdAt + SESSION_SECONDS * MILLISECONDS_PER_SECOND,
    };
    if (
      !repository.completeLogin({
        id,
        passwordHash,
        session,
        previousTokenHash: previousToken
          ? tokens.digest(previousToken)
          : undefined,
      })
    ) {
      throw new WrongPasswordError();
    }
    return token;
  }
}
