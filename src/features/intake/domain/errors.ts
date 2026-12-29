import { RelayError } from "@/shared/errors/relay-error";

/** Signals that a webhook body exceeded the accepted byte limit. */
export class BodyTooLargeError extends RelayError {
  readonly code = "intake_body_too_large";
  readonly status = 413;
}

/** Signals that the owner must replace an unreadable intake address. */
export class IntakeAddressUnavailableError extends RelayError {
  readonly code = "intake_address_unavailable";
  readonly status = 409;
}
