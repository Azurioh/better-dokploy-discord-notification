import { type ErrorContext, RelayError } from "@/shared/errors/relay-error";

type PersonCode =
  | "person_not_found"
  | "person_id_taken"
  | "person_name_taken"
  | "person_in_use";

/** Describes a failure to change a person or role with client-safe context. */
export class PersonError extends RelayError {
  readonly code: PersonCode;
  readonly status: number;
  override readonly context: ErrorContext;

  constructor(params: {
    code: PersonCode;
    status: number;
    context?: ErrorContext;
  }) {
    super();
    this.code = params.code;
    this.status = params.status;
    this.context = params.context ?? {};
  }
}
