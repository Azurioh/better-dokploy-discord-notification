import { createFileRoute } from "@tanstack/react-router";

const HEALTH_STATUS = { status: "ok" };

/** Exposes a liveness endpoint for the running application. */
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () => Response.json(HEALTH_STATUS),
    },
  },
});
