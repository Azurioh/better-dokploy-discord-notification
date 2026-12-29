import { createFileRoute, redirect } from "@tanstack/react-router";

/** Opens the available owner settings after authentication. */
export const Route = createFileRoute("/_app/")({
  beforeLoad: () => {
    throw redirect({ to: "/reglages", replace: true });
  },
});
