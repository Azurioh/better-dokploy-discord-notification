import type {
  AuthRepository,
  SessionTokens,
} from "@/features/auth/application/ports";
import type { Clock } from "@/shared/providers/clock";

type Dependencies = {
  repository: AuthRepository;
  tokens: SessionTokens;
  clock: Clock;
};

/** Checks that a session token has a live persisted session. */
export class CheckSession {
  constructor(private readonly dependencies: Dependencies) {}

  execute(token: string | undefined): boolean {
    if (!token) {
      return false;
    }
    const { repository, tokens, clock } = this.dependencies;
    const session = repository.findSession(tokens.digest(token));
    return session !== null && session.expiresAt > clock.now();
  }
}
