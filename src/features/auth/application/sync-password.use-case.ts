import type {
  AuthRepository,
  PasswordHasher,
} from "@/features/auth/application/ports";

type Dependencies = { repository: AuthRepository; hasher: PasswordHasher };

/** Updates an existing owner password and revokes sessions if it changed. */
export class SyncPassword {
  constructor(private readonly dependencies: Dependencies) {}

  async execute(password: string): Promise<void> {
    const { repository, hasher } = this.dependencies;
    let previousHash = repository.findPasswordHash();
    let replacement: string | undefined;
    while (previousHash !== null) {
      if (await hasher.verify({ password, hash: previousHash })) {
        return;
      }
      replacement ??= await hasher.hash(password);
      if (
        repository.rotatePassword({ previousHash, passwordHash: replacement })
      ) {
        return;
      }
      previousHash = repository.findPasswordHash();
    }
  }
}
