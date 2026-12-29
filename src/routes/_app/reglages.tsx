import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { ConnectionCard } from "@/features/intake/presentation/connection-card";
import { getConnection } from "@/features/intake/presentation/intake.functions";
import { ReplaceAddressCard } from "@/features/intake/presentation/replace-address-card";
import { useConnection } from "@/features/intake/presentation/use-connection";
import { PageHeader } from "@/shared/ui/page-header";
import { ThemePicker } from "@/shared/ui/theme/theme-picker";

const root = getRouteApi("__root__");

/** Displays the owner's settings. */
export const Route = createFileRoute("/_app/reglages")({
  component: SettingsPage,
  loader: () => getConnection().catch(() => undefined),
  head: () => ({ meta: [{ title: "Réglages" }] }),
});

function SettingsPage() {
  const theme = root.useLoaderData();
  const { connection, copy, copyAddress, replacement } = useConnection(
    Route.useLoaderData(),
  );
  return (
    <>
      <PageHeader title="Réglages" />
      <ConnectionCard
        connection={connection}
        copy={copy}
        copyAddress={copyAddress}
        replacing={replacement.isPending}
      />
      <ReplaceAddressCard
        replacement={replacement}
        copying={copy.kind === "pending"}
      />
      <ThemePicker theme={theme} />
    </>
  );
}
