import type {
  IntakeConnection,
  IntakeCredential,
  IntakeRepository,
  ReceivedMessage,
} from "@/features/intake/application/ports";

type State = IntakeCredential & IntakeConnection;

/** Provides the intake persistence contract for use case tests. */
export class InMemoryIntakeRepository implements IntakeRepository {
  readonly received: ReceivedMessage[] = [];

  constructor(private state: State) {}

  /** Reads the active digest. */
  getHash(): string {
    return this.state.hash;
  }

  /** Reads the encrypted address and latest test timestamp. */
  getConnection(): IntakeConnection {
    return {
      encrypted: this.state.encrypted,
      lastTestAt: this.state.lastTestAt,
    };
  }

  /** Records a delivery and any test timestamp if its credential is current. */
  store(params: {
    message: ReceivedMessage;
    acceptsHash: (hash: string) => boolean;
  }): boolean {
    const { message, acceptsHash } = params;
    if (!acceptsHash(this.state.hash)) {
      return false;
    }
    this.received.push(message);
    if (message.isTest) {
      this.state = { ...this.state, lastTestAt: message.receivedAt };
    }
    return true;
  }

  /** Replaces the address and clears the previous test. */
  replace(credential: IntakeCredential): void {
    this.state = { ...credential, lastTestAt: null };
  }
}
