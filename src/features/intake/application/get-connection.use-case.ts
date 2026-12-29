import type {
  IntakeRepository,
  OpenIntakeSecret,
} from "@/features/intake/application/ports";
import { buildIntakeAddress } from "@/features/intake/application/reveal-intake-address.use-case";
import type { Clock } from "@/shared/providers/clock";

const MASK = "••••••••";

type Dependencies = {
  repository: IntakeRepository;
  open: OpenIntakeSecret;
  origin: string;
  timeZone: string;
  clock: Clock;
};

/** Reads owner-visible connection status without exposing the secret. */
export class GetConnection {
  constructor(private readonly deps: Dependencies) {}

  /** Returns the masked address, decryptability and latest test. */
  execute() {
    const { repository, open, origin, timeZone, clock } = this.deps;
    const { encrypted, lastTestAt } = repository.getConnection();
    return {
      maskedAddress: buildIntakeAddress({ origin, secret: MASK }),
      canReveal: open(encrypted) !== null,
      lastTestAt,
      timeZone,
      now: clock.now(),
    };
  }
}
