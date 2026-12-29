import type { FailureCode } from "@/shared/discord/discord-gateway";
import { type ErrorContext, RelayError } from "@/shared/errors/relay-error";

type DestinationCode =
  | "destination_not_found"
  | "destination_duplicate"
  | "destination_name_taken"
  | "destination_in_use"
  | "destination_changed"
  | "destination_invalid_name";

/** Signals a destination or Discord error with only client-safe details. */
export class DestinationError extends RelayError {
  readonly code: DestinationCode | FailureCode;
  readonly status: number;
  override readonly context: ErrorContext;

  constructor(params: {
    code: DestinationCode | FailureCode;
    status: number;
    context?: ErrorContext;
  }) {
    super();
    this.code = params.code;
    this.status = params.status;
    this.context = params.context ?? {};
  }
}
