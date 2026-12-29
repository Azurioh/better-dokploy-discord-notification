import type {
  AuthRepository,
  SessionTokens,
} from "@/features/auth/application/ports";

type Dependencies = { repository: AuthRepository; tokens: SessionTokens };

/** Revokes the named session. */
export class LogOut {
  constructor(private readonly dependencies: Dependencies) {}

  execute(token: string): void {
    this.dependencies.repository.deleteSession(
      this.dependencies.tokens.digest(token),
    );
  }
}
