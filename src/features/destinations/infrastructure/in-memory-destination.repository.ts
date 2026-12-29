import type { DestinationRepository } from "@/features/destinations/application/ports";
import type {
  Destination,
  StoredDestination,
} from "@/features/destinations/domain/destination";
import { DestinationError } from "@/features/destinations/domain/errors";

/** Provides the destination port for application tests without SQLite. */
export class InMemoryDestinationRepository implements DestinationRepository {
  private readonly records = new Map<number, StoredDestination>();
  private nextId = 1;
  readonly references = new Map<
    number,
    { rules: string[]; defaultDestination: boolean }
  >();

  /** Returns summaries without credential or rate-limit state. */
  list(): Destination[] {
    return Array.from(
      this.records.values(),
      ({ id, name, status, webhookName, lastSentAt }) => ({
        id,
        name,
        status,
        webhookName,
        lastSentAt,
        ruleCount: this.references.get(id)?.rules.length ?? 0,
      }),
    );
  }

  /** Finds a stored destination. */
  find(id: number): StoredDestination | null {
    return this.records.get(id) ?? null;
  }

  /** Checks address and name uniqueness against other destinations. */
  assertAvailable(
    input: Parameters<DestinationRepository["assertAvailable"]>[0],
  ): void {
    for (const record of this.records.values()) {
      if (record.id === input.id) {
        continue;
      }
      if (
        record.webhookId === input.address?.webhookId &&
        record.threadId === input.address.threadId
      ) {
        throw new DestinationError({
          code: "destination_duplicate",
          status: 409,
          context: { name: record.name },
        });
      }
      if (record.name === input.name) {
        throw new DestinationError({
          code: "destination_name_taken",
          status: 409,
        });
      }
    }
  }

  /** Saves a new destination. */
  add(record: Omit<StoredDestination, "id">): void {
    this.assertAvailable({ name: record.name, address: record });
    const id = this.nextId++;
    this.records.set(id, { ...record, id });
  }

  /** Applies an edit to the current address. */
  update(params: Parameters<DestinationRepository["update"]>[0]): void {
    const { current, name, connection } = params;
    const latest = this.find(current.id);
    if (
      !latest ||
      latest.tokenEncrypted !== current.tokenEncrypted ||
      latest.name !== current.name
    ) {
      throw new DestinationError({ code: "destination_changed", status: 409 });
    }
    this.assertAvailable({ id: current.id, name, address: connection });
    const record = connection
      ? { ...latest, ...connection, name, status: "ok" as const }
      : { ...latest, name };
    this.records.set(current.id, record);
  }

  /** Removes a destination after checking references. */
  delete(id: number): void {
    const used = this.references.get(id);
    if (used && (used.rules.length > 0 || used.defaultDestination)) {
      throw new DestinationError({
        code: "destination_in_use",
        status: 409,
        context: {
          rules: used.rules.join(", "),
          defaultDestination: used.defaultDestination,
        },
      });
    }
    if (!this.records.delete(id)) {
      throw new DestinationError({
        code: "destination_not_found",
        status: 404,
      });
    }
  }

  /** Records the result only against the credential that was tested. */
  finishTest(
    params: Parameters<DestinationRepository["finishTest"]>[0],
  ): boolean {
    const { claimed, state } = params;
    const record = this.find(claimed.id);
    if (!record || record.tokenEncrypted !== claimed.tokenEncrypted) {
      return false;
    }
    this.records.set(claimed.id, { ...record, ...state });
    return true;
  }
}
