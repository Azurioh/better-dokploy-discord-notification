import { createFileRoute } from "@tanstack/react-router";
import { getContainer } from "@/app/container.server";

function health() {
  try {
    getContainer().database.sqlite.prepare("SELECT 1").get();
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}

/** Reports whether the SQLite connection can execute a query. */
export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: health } },
});
