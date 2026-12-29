import type { ActivityReader } from "@/features/activity/application/ports";
import { summarizeDelivery } from "@/features/activity/domain/delivery-summary";
import type { Clock } from "@/shared/providers/clock";

const PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Lists a cursor page and reports the recent delivery failures. */
export class ListActivity {
  constructor(
    private readonly dependencies: {
      reader: ActivityReader;
      clock: Clock;
      timeZone: string;
      sendingPaused?: boolean;
    },
  ) {}

  /** Returns at most fifty messages and a cursor when more exist. */
  execute(input: { failuresOnly: boolean; before: number | null }) {
    const { reader, clock, timeZone } = this.dependencies;
    const now = clock.now();
    const rows = reader.list({ ...input, limit: PAGE_SIZE + 1 });
    const entries = rows.slice(0, PAGE_SIZE).map(({ counts, ...event }) => ({
      ...event,
      result: summarizeDelivery({ ...event, counts }),
    }));
    return {
      entries,
      nextCursor: rows.length > PAGE_SIZE ? (entries.at(-1)?.id ?? null) : null,
      failures: reader.recentFailures(now - DAY_MS),
      sendingPaused: this.dependencies.sendingPaused ?? false,
      now,
      timeZone,
    };
  }
}
