import type { MessageRepository } from "@/features/relay/application/ports";
import { routeEvent } from "@/features/relay/application/process-messages.use-case";
import { findLateBackups } from "@/features/relay/domain/late-backups";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import type { Clock } from "@/shared/providers/clock";

const OUTAGE_AFTER_MS = 10 * 60 * 1000;

/** Advances the watch and evaluates late backup notifications. */
export class WatchLateBackups {
  private throughId: number | null = null;

  constructor(
    private readonly dependencies: {
      repository: MessageRepository;
      clock: Clock;
      toDate: (timestamp: number) => Date;
      timeZone: string;
    },
  ) {}

  /** Queues alerts once the receipts waiting when the watch became due are processed. */
  execute(): boolean {
    const { repository, clock, toDate, timeZone } = this.dependencies;
    const now = clock.now();
    const receivedAt = toDate(now);
    this.throughId = repository.watch({
      throughId: this.throughId,
      now,
      outageAfterMs: OUTAGE_AFTER_MS,
      evaluate({ series, watchSince, transaction }) {
        for (const candidate of findLateBackups({
          series,
          now: receivedAt,
          watchSince,
        })) {
          const event: RelayEvent = {
            ...candidate.event,
            kind: "late_backup",
            outcome: null,
            situations: ["late_backup"],
            errorText: null,
            detailMessage: null,
            buildLink: null,
            receivedAt,
          };
          const deliveries = routeEvent({ event, transaction, timeZone });
          transaction.complete({
            id: null,
            lateBackupOfId: candidate.observationId,
            event,
            seriesKey: candidate.seriesKey,
            deliveries,
            now,
          });
        }
      },
    });
    return this.throughId === null;
  }
}
