import { RelayError } from "@/shared/errors/relay-error";

const STATUS = {
  sending_paused: 409,
  delivery_invalid: 400,
  delivery_not_found: 404,
  delivery_not_failed: 409,
  destination_deleted: 409,
  recipient_confirmation_required: 409,
  webhook_refused: 409,
} as const;

/** A client-safe reason why a delivery cannot be resent. */
export class ResendError extends RelayError {
  readonly status: number;

  constructor(readonly code: keyof typeof STATUS) {
    super();
    this.status = STATUS[code];
  }
}
