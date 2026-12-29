import { RelayError } from "@/shared/errors/relay-error";
import type { Clock } from "@/shared/providers/clock";

/** Rejects reconciliation while the queue is running. */
class SendingActiveError extends RelayError {
  readonly code = "sending_active";
  readonly status = 409;
}

/** Abandons restored work only while outbound sending is paused. */
export class AbandonWaiting {
  constructor(
    private readonly dependencies: {
      sendingPaused: boolean;
      abandon: (now: number) => void;
      clock: Clock;
    },
  ) {}

  /** Marks all currently waiting work as abandoned. */
  execute(): void {
    const { sendingPaused, abandon, clock } = this.dependencies;
    if (!sendingPaused) {
      throw new SendingActiveError();
    }
    abandon(clock.now());
  }
}
