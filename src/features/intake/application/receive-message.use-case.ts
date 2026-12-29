import type { IntakeRepository } from "@/features/intake/application/ports";
import { isDokployTest } from "@/shared/domain/is-dokploy-test";
import type { Clock } from "@/shared/providers/clock";

type Dependencies = {
  repository: IntakeRepository;
  clock: Clock;
  digest: (secret: string) => string;
  matches: (params: { expected: string; actual: string }) => boolean;
};

/** Authorizes and durably records an incoming Dokploy message. */
export class ReceiveMessage {
  constructor(private readonly dependencies: Dependencies) {}

  /**
   * Checks the secret before reading and rechecks under the write lock.
   * @param params Presented secret and a deferred body reader.
   * @returns Whether the message was accepted and stored.
   * @throws If reading or persisting fails.
   */
  async execute(params: {
    secret: string;
    readBody: () => Promise<string>;
  }): Promise<boolean> {
    const { repository, clock, digest, matches } = this.dependencies;
    const actual = digest(params.secret);
    const acceptsHash = (expected: string) => matches({ expected, actual });
    if (!acceptsHash(repository.getHash())) {
      return false;
    }
    const rawBody = await params.readBody();
    return repository.store({
      acceptsHash,
      message: {
        rawBody,
        receivedAt: clock.now(),
        isTest: isDokployTest(rawBody),
      },
    });
  }
}
