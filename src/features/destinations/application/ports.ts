import type {
  Destination,
  DestinationConnection,
  StoredDestination,
} from "@/features/destinations/domain/destination";
import type { FailureCode } from "@/shared/discord/discord-gateway";

/** Port for storing and querying destinations and their delivery state. */
export interface DestinationRepository {
  list(): Destination[];
  find(id: number): StoredDestination | null;
  assertAvailable(params: {
    id?: number;
    name: string;
    address?: { webhookId: string; threadId: string };
  }): void;
  add(record: Omit<StoredDestination, "id">): void;
  update(params: {
    current: StoredDestination;
    name: string;
    connection?: DestinationConnection;
  }): void;
  delete(id: number): void;
  finishTest(params: {
    claimed: StoredDestination;
    state: Partial<Pick<StoredDestination, "status" | "lastSentAt">>;
  }): boolean;
}

/** Port for sealing and opening destination tokens. */
export interface DestinationSecrets {
  encrypt(input: { value: string; purpose: string }): string;
  decrypt(input: { value: string; purpose: string }): string;
}

/** Describes the visible outcome of sending a test directly. */
export type DestinationTestResult =
  { status: "sent" } | { status: "failed"; code: FailureCode };
