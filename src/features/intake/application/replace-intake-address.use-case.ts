import type { IntakeRepository } from "@/features/intake/application/ports";

type Dependencies = {
  repository: IntakeRepository;
  create: () => string;
  digest: (secret: string) => string;
  seal: (secret: string) => string;
};

/** Replaces the intake credential and clears its test status. */
export class ReplaceIntakeAddress {
  constructor(private readonly deps: Dependencies) {}

  /** Generates, encrypts and persists both parts of the new credential. */
  execute(): void {
    const { repository, create, digest, seal } = this.deps;
    const secret = create();
    repository.replace({ hash: digest(secret), encrypted: seal(secret) });
  }
}
