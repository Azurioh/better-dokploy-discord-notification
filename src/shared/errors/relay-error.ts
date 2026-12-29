/** Values safe to expose alongside a stable error code. */
export type ErrorContext = Readonly<Record<string, string | number | boolean>>;

/** Provides HTTP status and client-safe context for an application error. */
export abstract class RelayError extends Error {
  abstract readonly code: string;
  abstract readonly status: number;
  readonly context: ErrorContext = {};
}

/** Signals an unexpected internal failure. */
export class InternalError extends RelayError {
  readonly code = "internal_error";
  readonly status = 500;
}
