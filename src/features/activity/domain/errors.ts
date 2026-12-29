import { RelayError } from "@/shared/errors/relay-error";

/** Identifies a message that is unavailable in activity history. */
export class MessageNotFoundError extends RelayError {
  readonly code = "message_not_found";
  readonly status = 404;
}
