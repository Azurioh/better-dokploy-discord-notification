import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { SettingsIcon } from "@/shared/ui/icons";

type Props = {
  children: ReactNode;
  desktopAction: ReactNode;
  mobileAction: ReactNode;
};

function Navigation() {
  return (
    <nav aria-label="Principale" className="grid grid-cols-5 md:flex md:gap-f5">
      <Link
        to="/reglages"
        className="col-start-5 flex min-h-[50px] flex-col items-center justify-center gap-f3 px-f13 text-[12px]/[16px] font-semibold text-link md:min-h-[44px] md:flex-row md:gap-f8 md:rounded-f8 md:bg-raised md:py-f8 md:text-[15px]/[23px] md:text-ink"
      >
        <SettingsIcon />
        Réglages
      </Link>
    </nav>
  );
}

/** Frames the protected pages with desktop and mobile navigation. */
export function AppShell({ children, desktopAction, mobileAction }: Props) {
  return (
    <div className="grid justify-items-center">
      <header className="hidden w-full border-b border-line bg-surface md:grid md:justify-items-center">
        <div className="flex w-full max-w-[1200px] items-center justify-between gap-f34 px-f34 py-f8">
          <div className="flex items-center gap-f34">
            <span className="text-lg font-bold">Relais</span>
            <Navigation />
          </div>
          {desktopAction}
        </div>
      </header>
      <main className="mb-f89 flex w-full max-w-[1200px] flex-col gap-f21 px-f13 pt-f21 pb-f34 md:mb-0 md:gap-f34 md:px-f34 md:pt-f34 md:pb-f55">
        {children}
        <div className="md:hidden">{mobileAction}</div>
      </main>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface px-f3 py-f5 after:block after:h-[env(safe-area-inset-bottom)] md:hidden">
        <Navigation />
      </div>
    </div>
  );
}
