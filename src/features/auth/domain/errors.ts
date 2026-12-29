import { RelayError } from "@/shared/errors/relay-error";

/** Indicates that the submitted password did not match. */
export class WrongPasswordError extends RelayError {
  readonly code = "auth_wrong_password";
  readonly status = 401;
}

/** Indicates that the request has no active session. */
export class UnauthorizedError extends RelayError {
  readonly code = "auth_unauthorized";
  readonly status = 401;
}

/** Indicates that the client or global login limit has been reached. */
export class LoginThrottledError extends RelayError {
  readonly code = "auth_throttled";
  readonly status = 429;
  override readonly context: { minutes: number };

  constructor(minutes: number) {
    super();
    this.context = { minutes };
  }
}
