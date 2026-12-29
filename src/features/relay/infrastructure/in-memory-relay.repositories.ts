import type {
  BackupCandidate,
  DeliveryClaim,
  DeliveryRepository,
  MessageRepository,
  MessageTransaction,
  RoutingDestination,
  RoutingRule,
  WaitingMessage,
} from "@/features/relay/application/ports";
import { ResendError } from "@/features/relay/domain/errors";

/** Provides controllable message history and routing data for use case tests. */
export class InMemoryMessageRepository
  implements MessageRepository, MessageTransaction
{
  readonly waiting: WaitingMessage[] = [];
  readonly completed: Parameters<MessageTransaction["complete"]>[0][] = [];
  readonly environments = new Map<string, string>();
  readonly rules: RoutingRule[] = [];
  readonly series: BackupCandidate[] = [];
  defaultDestination: RoutingDestination | null = null;
  constructor(private readonly watchSince: Date) {}

  /** Processes a waiting message using the in-memory transaction views. */
  processNext(run: Parameters<MessageRepository["processNext"]>[0]): boolean {
    const message = this.waiting[0];
    if (!message) {
      return false;
    }
    run(message, this);
    this.waiting.shift();
    return true;
  }

  /** Evaluates the configured backup history. */
  watch(input: Parameters<MessageRepository["watch"]>[0]): number | null {
    const throughId = input.throughId ?? this.waiting.at(-1)?.id ?? null;
    if (throughId !== null && this.waiting.some(({ id }) => id <= throughId)) {
      return throughId;
    }
    input.evaluate({
      series: this.series,
      watchSince: this.watchSince,
      transaction: this,
    });
    return null;
  }

  /** Finds the most recently learned name. */
  findEnvironmentName(id: string): string | null {
    return this.environments.get(id) ?? null;
  }

  /** Records the latest name. */
  saveEnvironment(
    input: Parameters<MessageTransaction["saveEnvironment"]>[0],
  ): void {
    this.environments.set(input.id, input.name);
  }

  /** Returns prior outcomes in reverse processing order. */
  previousOutcomes(
    input: Parameters<MessageTransaction["previousOutcomes"]>[0],
  ) {
    return [...this.completed].reverse().flatMap((record) => {
      if (
        record.id !== null &&
        record.id < input.beforeId &&
        record.seriesKey === input.seriesKey &&
        record.event.outcome
      ) {
        return [record.event.outcome];
      }
      return [];
    });
  }

  /** Reads the configured rules. */
  getRules(): RoutingRule[] {
    return this.rules;
  }

  /** Reads the configured fallback. */
  findDefaultDestination(): RoutingDestination | null {
    return this.defaultDestination;
  }

  /** Stores the evaluated event and frozen payloads. */
  complete(input: Parameters<MessageTransaction["complete"]>[0]): void {
    this.completed.push(structuredClone(input));
  }
}

/** Provides an observable delivery port for application-level tests. */
export class InMemoryDeliveryRepository implements DeliveryRepository {
  readonly pending: DeliveryClaim[] = [];
  readonly finished: Parameters<DeliveryRepository["finish"]>[0][] = [];
  readonly refused = new Set<number>();

  /** Takes a bounded group of pending fixtures. */
  claim(input: Parameters<DeliveryRepository["claim"]>[0]): DeliveryClaim[] {
    return this.pending.splice(0, input.parallel);
  }

  /** Records an attempt result for assertions and explicit resends. */
  finish(input: Parameters<DeliveryRepository["finish"]>[0]): void {
    if (input.result.status === "failed" && input.result.refused) {
      this.refused.add(input.claim.destinationId);
    }
    this.finished.push(input);
  }

  /** Queues a failed fixture once, unless its destination remains refused. */
  resend(input: Parameters<DeliveryRepository["resend"]>[0]): void {
    const previous = [...this.finished]
      .reverse()
      .find(({ claim }) => claim.id === input.id);
    if (!previous) {
      throw new ResendError("delivery_not_found");
    }
    const { claim, result } = previous;
    if (
      result.status !== "failed" ||
      this.pending.some(({ id }) => id === claim.id)
    ) {
      throw new ResendError("delivery_not_failed");
    }
    if (this.refused.has(claim.destinationId)) {
      throw new ResendError("webhook_refused");
    }
    this.pending.push({ ...claim, attempts: 0 });
  }
}
