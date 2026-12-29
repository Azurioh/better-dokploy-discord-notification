import { RelayError } from "@/shared/errors/relay-error";

const STATUS = {
  rule_invalid: 400,
  rule_mentions_over_limit: 400,
  rule_not_found: 404,
  rule_destination_not_found: 404,
  rule_person_not_found: 404,
} as const;

/** A client-safe failure while editing rule configuration. */
export class RuleError extends RelayError {
  readonly status: number;

  constructor(readonly code: keyof typeof STATUS) {
    super();
    this.status = STATUS[code];
  }
}
