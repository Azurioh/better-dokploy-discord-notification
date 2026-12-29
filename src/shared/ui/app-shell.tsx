import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { SettingsIcon } from "@/shared/ui/icons";

type Props = {
  children: ReactNode;
  desktopAction: ReactNode;
  mobileAction: ReactNode;
};

const NAV_LINK =
  "flex min-h-[50px] flex-col items-center justify-center gap-f3 whitespace-nowrap font-medium text-[12px]/[16px] text-muted aria-[current=page]:font-semibold aria-[current=page]:text-link md:min-h-[44px] md:flex-row md:gap-f8 md:rounded-f8 md:px-f13 md:py-f8 md:text-[15px]/[23px] md:aria-[current=page]:bg-raised md:aria-[current=page]:text-ink";

function DestinationIcon() {
  return (
    <svg
      className="size-[22px] shrink-0 md:size-[20px]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12h12M12 6l6 6-6 6M21 4v16" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg
      className="size-[22px] shrink-0 md:size-[20px]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21c0-4 3-7 7-7s7 3 7 7M17 5a4 4 0 0 1 0 7M19 15c2 1 3 3 3 6" />
    </svg>
  );
}

function Navigation() {
  const pathname = useLocation({ select: ({ pathname }) => pathname });
  return (
    <nav aria-label="Principale" className="grid grid-cols-5 md:flex md:gap-f5">
      <Link
        to="/"
        activeOptions={{ exact: true, includeSearch: false }}
        inactiveProps={{
          "aria-current": pathname.startsWith("/messages/")
            ? "page"
            : undefined,
        }}
        className={NAV_LINK}
      >
        <svg
          className="size-[22px] shrink-0 md:size-[20px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 12h4l3-8 4 16 3-8h4" />
        </svg>
        Activité
      </Link>
      <Link to="/regles" className={NAV_LINK}>
        <svg
          className="size-[22px] shrink-0 md:size-[20px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h9M17 18h3" />
          <circle cx="15" cy="6" r="2" />
          <circle cx="9" cy="12" r="2" />
          <circle cx="15" cy="18" r="2" />
        </svg>
        Règles
      </Link>
      <Link to="/destinations" className={NAV_LINK}>
        <DestinationIcon />
        Destinations
      </Link>
      <Link to="/personnes" className={NAV_LINK}>
        <PeopleIcon />
        Personnes
      </Link>
      <Link to="/reglages" className={NAV_LINK}>
        <SettingsIcon />
        Réglages
      </Link>
    </nav>
  );
}

/** Frames the protected pages with desktop and mobile navigation. */
export function AppShell({ children, desktopAction, mobileAction }: Props) {
  const pathname = useLocation({ select: ({ pathname }) => pathname });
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
      <main className="flex w-full max-w-[1200px] flex-col gap-f21 px-f13 pt-f21 pb-f34 md:gap-f34 md:px-f34 md:pt-f34 md:pb-f55">
        {children}
        {pathname === "/reglages" && (
          <div className="md:hidden">{mobileAction}</div>
        )}
      </main>
      <div
        aria-hidden="true"
        className="h-[calc(var(--spacing-f55)_+_var(--spacing-f5)_+_var(--spacing-f1)_+_env(safe-area-inset-bottom))] md:hidden"
      />
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface px-f3 py-f5 after:block after:h-[env(safe-area-inset-bottom)] md:hidden">
        <Navigation />
      </div>
    </div>
  );
}
