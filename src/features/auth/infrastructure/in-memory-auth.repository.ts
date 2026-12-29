import type {
  AuthRepository,
  LoginReservation,
  Session,
} from "@/features/auth/application/ports";
import {
  LOGIN_WINDOW_MS,
  loginWaitMinutes,
} from "@/features/auth/domain/login-throttle";
import { InternalError } from "@/shared/errors/relay-error";

type Attempt = { id: number; clientKey: string; attemptedAt: number };

/** Exercises authentication use cases without SQLite. */
export class InMemoryAuthRepository implements AuthRepository {
  private attempts: Attempt[] = [];
  private nextId = 1;
  private readonly sessions = new Map<string, Session>();

  constructor(private passwordHash: string | null) {}

  reserveLogin(params: { clientKey: string; now: number }): LoginReservation {
    const { clientKey, now } = params;
    this.attempts = this.attempts.filter(
      ({ attemptedAt }) => attemptedAt > now - LOGIN_WINDOW_MS,
    );
    const minutes = loginWaitMinutes({
      attempts: this.attempts,
      clientKey,
      now,
    });
    if (minutes > 0) {
      return { minutes };
    }
    if (this.passwordHash === null) {
      throw new InternalError();
    }
    const id = this.nextId++;
    this.attempts.push({ id, clientKey, attemptedAt: now });
    return { id, passwordHash: this.passwordHash };
  }

  completeLogin(params: {
    id: number;
    passwordHash: string;
    session: Session;
    previousTokenHash?: string;
  }): boolean {
    const { id, passwordHash, session, previousTokenHash } = params;
    if (this.passwordHash !== passwordHash) {
      return false;
    }
    this.attempts = this.attempts.filter((attempt) => attempt.id !== id);
    for (const [digest, existing] of this.sessions) {
      if (
        existing.expiresAt <= session.createdAt ||
        digest === previousTokenHash
      ) {
        this.sessions.delete(digest);
      }
    }
    this.sessions.set(session.tokenHash, session);
    return true;
  }

  findSession(tokenHash: string): Session | null {
    return this.sessions.get(tokenHash) ?? null;
  }

  deleteSession(tokenHash: string): void {
    this.sessions.delete(tokenHash);
  }

  findPasswordHash(): string | null {
    return this.passwordHash;
  }

  rotatePassword(params: {
    previousHash: string;
    passwordHash: string;
  }): boolean {
    if (this.passwordHash !== params.previousHash) {
      return false;
    }
    this.passwordHash = params.passwordHash;
    this.sessions.clear();
    return true;
  }
}
