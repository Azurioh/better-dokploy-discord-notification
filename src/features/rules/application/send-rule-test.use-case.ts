import { z } from "zod";
import type {
  RuleReader,
  RuleTestOutcome,
  RuleTestTransport,
} from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import { previewEvent } from "@/features/rules/domain/rule-draft";
import { buildMessage } from "@/shared/discord/build-message";
import { findSelectedEvent } from "@/shared/domain/match-rule";
import { ruleSchema } from "@/shared/domain/rule";

const ID = z.int().positive();
const STORED_ID = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .refine((value) => Number.isSafeInteger(Number(value)));
const MAX_TIMESTAMP = 8_640_000_000_000_000;

/** Validates only the draft fields relevant to a direct test. */
export const ruleTestInput = z.object({
  rule: ruleSchema.omit({ name: true, conditions: true, active: true }).extend({
    destinationIds: ruleSchema.shape.destinationIds.and(z.array(STORED_ID)),
    personIds: ruleSchema.shape.personIds.and(z.array(STORED_ID)),
  }),
  messageId: ID.optional(),
  timestamp: z.int().min(0).max(MAX_TIMESTAMP),
});

/** A displayed test result with a public destination name. */
export type RuleTestResult = {
  id: number;
  name: string | null;
  outcome: RuleTestOutcome;
};

/** Sends a rule preview to its selected channels with every ping disabled. */
export class SendRuleTest {
  constructor(
    private readonly dependencies: {
      reader: RuleReader;
      transport: RuleTestTransport;
      toDate: (timestamp: number) => Date;
      timeZone: string;
    },
  ) {}

  /** Resolves the preview example and sends to each channel independently. */
  async execute(
    input: z.infer<typeof ruleTestInput>,
  ): Promise<RuleTestResult[]> {
    const { reader, transport, toDate, timeZone } = this.dependencies;
    const { rule: draft, messageId, timestamp } = input;
    const sample =
      messageId === undefined ? null : reader.findPreviewMessage(messageId);
    if (
      messageId !== undefined &&
      (!sample ||
        !findSelectedEvent({ event: sample.event, events: draft.events }))
    ) {
      throw new RuleError("rule_invalid");
    }
    const people = reader.listPeople();
    const personIds = [...draft.personIds].sort(
      (a, b) => Number(a) - Number(b),
    );
    const rule = {
      ...draft,
      name: "Test",
      conditions: [],
      active: true,
      personIds,
    };
    const event =
      sample?.event ??
      previewEvent({ rule, samples: [], now: toDate(timestamp) });
    const payload = buildMessage({ rule, event, people, timeZone });
    if (!payload) {
      throw new RuleError("rule_mentions_over_limit");
    }
    const message = {
      ...payload,
      allowed_mentions: { users: [], roles: [], parse: [] },
    };
    const destinations = new Map(
      reader.listDestinations().map(({ id, name }) => [id, name]),
    );
    const targets = [...new Set(draft.destinationIds.map(Number))];

    const results: RuleTestResult[] = [];
    for (const id of targets) {
      const name = destinations.get(id) ?? null;
      if (name === null) {
        results.push({
          id,
          name,
          outcome: { status: "failed", code: "destination_not_found" },
        });
        continue;
      }
      try {
        results.push({
          id,
          name,
          outcome: await transport.send({ id, message }),
        });
      } catch {
        results.push({
          id,
          name,
          outcome: { status: "failed", code: "delivery_uncertain" },
        });
      }
    }
    return results;
  }
}
