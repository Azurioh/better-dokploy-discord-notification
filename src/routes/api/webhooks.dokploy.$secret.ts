import { createFileRoute } from "@tanstack/react-router";
import { getContainer } from "@/app/container.server";
import { handleIntake } from "@/features/intake/presentation/intake-handler.server";

/** Accepts notifications addressed to the active Dokploy webhook. */
export const Route = createFileRoute("/api/webhooks/dokploy/$secret")({
  server: {
    handlers: {
      ANY: ({ request, params }) =>
        handleIntake({
          request,
          secret: params.secret,
          receiver: () => getContainer().receiveMessage,
        }),
    },
  },
});
