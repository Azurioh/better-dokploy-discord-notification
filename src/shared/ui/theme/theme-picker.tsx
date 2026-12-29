import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import type { Theme } from "@/shared/ui/theme/theme";
import { writeTheme } from "@/shared/ui/theme/theme.functions";

const TITLE_ID = "appearance-heading";
const OPTIONS = {
  auto: "Automatique",
  light: "Clair",
  dark: "Sombre",
} satisfies Record<Theme, string>;
const THEMES: readonly Theme[] = ["auto", "light", "dark"];

function useThemePicker(theme: Theme) {
  const router = useRouter();
  const [pending, setPending] = useState<Theme | null>(null);
  const [failed, setFailed] = useState(false);

  async function save(next: Theme) {
    if (pending !== null || theme === next) {
      return;
    }
    setPending(next);
    setFailed(false);
    document.documentElement.dataset.theme = next;
    try {
      await writeTheme({ data: next });
      await router.invalidate();
    } catch {
      document.documentElement.dataset.theme = theme;
      setFailed(true);
    } finally {
      setPending(null);
    }
  }

  return { save, pending, failed, selected: pending ?? theme };
}

/** Displays and updates the owner's browser appearance setting. */
export function ThemePicker({ theme }: { theme: Theme }) {
  const { save, pending, failed, selected } = useThemePicker(theme);
  return (
    <Card labelledBy={TITLE_ID}>
      <div className="flex flex-wrap items-center justify-between gap-f13">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-f3">
          <h2 id={TITLE_ID} className="text-[18px]/[26px] font-semibold">
            Apparence
          </h2>
          <p className="text-[15px]/[23px] text-muted">
            Automatique suit le réglage de ton appareil.
          </p>
        </div>
        <div
          aria-busy={pending !== null}
          className="flex w-full flex-wrap gap-f5 md:w-auto"
        >
          {THEMES.map((option) => (
            <Button
              key={option}
              variant="option"
              className="flex-1 px-f13!"
              aria-pressed={selected === option}
              disabled={pending !== null}
              onClick={() => void save(option)}
            >
              {OPTIONS[option]}
            </Button>
          ))}
        </div>
      </div>
      {failed && (
        <p role="alert" className="mt-f8 text-[15px]/[23px] text-danger">
          Impossible d’enregistrer l’apparence. Réessaie.
        </p>
      )}
    </Card>
  );
}
