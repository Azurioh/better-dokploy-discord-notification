import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { PageHeader } from "@/shared/ui/page-header";
import { ThemePicker } from "@/shared/ui/theme/theme-picker";

const root = getRouteApi("__root__");

/** Displays the owner's settings. */
export const Route = createFileRoute("/_app/reglages")({
  component: SettingsPage,
  head: () => ({ meta: [{ title: "Réglages" }] }),
});

function SettingsPage() {
  const theme = root.useLoaderData();
  return (
    <>
      <PageHeader title="Réglages" />
      <ThemePicker theme={theme} />
    </>
  );
}
