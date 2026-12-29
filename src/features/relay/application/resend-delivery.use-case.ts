import { z } from "zod";
import type { DeliveryRepository } from "@/features/relay/application/ports";
import { ResendError } from "@/features/relay/domain/errors";
import type { Clock } from "@/shared/providers/clock";

const inputSchema = z.object({
  id: z.int().positive(),
  recipientConfirmation: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});

/** Restarts a failed delivery at its original payload with a fresh attempt budget. */
export class ResendDelivery {
  constructor(
    private readonly dependencies: {
      repository: DeliveryRepository;
      clock: Clock;
      sendingPaused?: boolean;
    },
  ) {}

  /** Queues the failed delivery once and reports when its address needs replacement. */
  execute(input: { id: number; recipientConfirmation?: string }): void {
    if (this.dependencies.sendingPaused) {
      throw new ResendError("sending_paused");
    }
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ResendError("delivery_invalid");
    }
    this.dependencies.repository.resend({
      ...parsed.data,
      now: this.dependencies.clock.now(),
    });
  }
}
