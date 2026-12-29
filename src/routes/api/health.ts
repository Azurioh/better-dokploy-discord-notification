import { createFileRoute } from "@tanstack/react-router";
import { getContainer } from "@/app/container.server";
import { monotonicClock } from "@/shared/providers/clock";
import { hasFreshHeartbeat } from "@/shared/worker/heartbeat.server";

/** Returns the health response for the current process. */
export function health() {
  try {
    if (!hasFreshHeartbeat(monotonicClock.now())) {
      return Response.json({ status: "unavailable" }, { status: 503 });
    }
    getContainer().database.sqlite.prepare("SELECT 1").get();
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}

/** Reports whether SQLite and the local worker are available. */
export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: health } },
});
