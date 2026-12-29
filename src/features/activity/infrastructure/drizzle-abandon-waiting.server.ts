import { inArray, isNull } from "drizzle-orm";
import type { RelayDatabase } from "@/shared/db/database.server";
import { deliveries, messages } from "@/shared/db/schema.server";
import { RESTORE_ABANDONED } from "@/shared/domain/restore-abandoned";

/** Keeps restored history while preventing queued and unprocessed work from replaying. */
export function abandonWaiting(input: {
  db: RelayDatabase["db"];
  now: number;
}) {
  const { db, now } = input;
  db.transaction(
    (tx) => {
      tx.update(messages)
        .set({ processedAt: now, kind: RESTORE_ABANDONED })
        .where(isNull(messages.processedAt))
        .run();
      tx.update(deliveries)
        .set({
          status: "failed",
          failureCode: RESTORE_ABANDONED,
          failedAt: now,
          leaseUntil: null,
          nextAttemptAt: null,
        })
        .where(inArray(deliveries.status, ["pending", "sending"]))
        .run();
    },
    { behavior: "immediate" },
  );
}
