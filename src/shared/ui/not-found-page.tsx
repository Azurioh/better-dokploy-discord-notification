import { Link } from "@tanstack/react-router";

/**
 * Shows visitors how to return home when a page cannot be found.
 * @returns The not found page.
 */
export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-f13 py-f21">
      <div className="flex w-full max-w-[23.5625rem] flex-col gap-f13">
        <h1 className="text-2xl font-bold">Page introuvable</h1>
        <p className="text-muted">Cette page n’existe pas.</p>
        <Link
          to="/"
          className="flex min-h-11 items-center justify-center rounded-f8 bg-brand px-f21 py-f8 font-semibold text-on-brand"
        >
          Retourner à l’accueil
        </Link>
      </div>
    </main>
  );
}
