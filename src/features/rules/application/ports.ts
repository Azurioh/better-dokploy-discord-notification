import type { FailureCode } from "@/shared/discord/discord-gateway";
import type {
  DiscordMessage,
  DiscordPerson,
} from "@/shared/discord/discord-message";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import type { Rule } from "@/shared/domain/rule";

/** Transactional operations for owner-managed rules and fallback routing. */
export interface RuleRepository {
  save(input: { id?: number; rule: Rule; now: number }): number;
  delete(id: number): void;
  setActive(input: { id: number; active: boolean; now: number }): void;
  setDefaultDestination(destinationId: number | null): void;
}

/** A saved rule with its owner-facing identifier. */
export type SavedRule = { id: number; rule: Rule };

/** A public name and identifier for a Discord destination. */
export type RuleDestination = { id: number; name: string };

/** A saved mention with the name shown in the editor. */
export type RulePerson = DiscordPerson & { name: string };

/** A normalized message suitable for evaluating a draft. */
export type RuleMessage = { id: number; event: RelayEvent };

/** Names learned from Dokploy for use in conditions. */
export type RuleChoices = { projects: string[]; environments: string[] };

/** Reads the owner-facing rule data without returning webhook credentials. */
export interface RuleReader {
  listRules(): SavedRule[];
  findRule(id: number): SavedRule | null;
  listDestinations(): RuleDestination[];
  listPeople(): RulePerson[];
  findDefaultDestination(): number | null;
  recentMessages(): RuleMessage[];
  previewMessages(): RuleMessage[];
  findPreviewMessage(id: number): RuleMessage | null;
  conditionChoices(): RuleChoices;
}

/** A safe, per-channel result of a direct test. */
export type RuleTestOutcome =
  | { status: "sent" }
  | { status: "failed"; code: FailureCode | "destination_not_found" };

/** Delivers a test through a saved destination using its existing delivery guard. */
export interface RuleTestTransport {
  send(input: {
    id: number;
    message: DiscordMessage;
  }): Promise<RuleTestOutcome>;
}
