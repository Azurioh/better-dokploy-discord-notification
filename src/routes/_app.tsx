import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import {
  checkOwnerSession,
  logOut,
} from "@/features/auth/presentation/auth.functions";
import { AppShell } from "@/shared/ui/app-shell";
import { Button } from "@/shared/ui/button";

/** Protects the application shell and all its child routes. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    try {
      await checkOwnerSession();
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "auth_unauthorized"
      ) {
        throw redirect({ to: "/connexion", replace: true });
      }
      throw error;
    }
  },
  component: ProtectedShell,
  head: () => ({
    meta: [
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
    ],
  }),
});

function useLogout() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit() {
    setPending(true);
    setFailed(false);
    try {
      await logOut();
      router.clearCache();
      await router.navigate({ to: "/connexion", replace: true });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "auth_unauthorized"
      ) {
        await router.navigate({ to: "/connexion", replace: true });
        return;
      }
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return { submit, pending, failed };
}

function ProtectedShell() {
  const { submit, pending, failed } = useLogout();
  const label = pending ? "Déconnexion…" : "Se déconnecter";
  return (
    <AppShell
      desktopAction={
        <Button
          className="px-0! font-normal!"
          variant="quiet"
          disabled={pending}
          onClick={() => void submit()}
        >
          {label}
        </Button>
      }
      mobileAction={
        <Button
          className="w-full"
          variant="secondary"
          disabled={pending}
          onClick={() => void submit()}
        >
          {label}
        </Button>
      }
    >
      <Outlet />
      {failed && (
        <p role="alert" className="text-danger">
          Impossible de te déconnecter. Réessaie.
        </p>
      )}
    </AppShell>
  );
}
