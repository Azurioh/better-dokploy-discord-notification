import type {
  IntakeRepository,
  OpenIntakeSecret,
} from "@/features/intake/application/ports";
import { IntakeAddressUnavailableError } from "@/features/intake/domain/errors";

const INTAKE_PATH = "/api/webhooks/dokploy/";

/** Builds the public intake address with a real or masked credential. */
export function buildIntakeAddress(params: {
  origin: string;
  secret: string;
}): string {
  return params.origin + INTAKE_PATH + params.secret;
}

type Dependencies = {
  repository: IntakeRepository;
  open: OpenIntakeSecret;
  origin: string;
};

/** Reveals the current address after a deliberate owner action. */
export class RevealIntakeAddress {
  constructor(private readonly deps: Dependencies) {}

  /** Returns the address or signals that the encrypted credential cannot be read. */
  execute(): string {
    const { repository, open, origin } = this.deps;
    const secret = open(repository.getConnection().encrypted);
    if (secret === null) {
      throw new IntakeAddressUnavailableError();
    }
    return buildIntakeAddress({ origin, secret });
  }
}
