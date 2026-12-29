function reloadPage() {
  window.location.reload();
}

/**
 * Displays a generic failure and an action to reload the page.
 * @returns The error page.
 */
export function ErrorPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-f13 py-f21">
      <div className="flex w-full max-w-[23.5625rem] flex-col gap-f13">
        <h1 className="text-2xl font-bold">Une erreur est survenue</h1>
        <p className="text-muted">Recharge la page pour réessayer.</p>
        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-f8 bg-brand px-f21 py-f8 font-semibold text-on-brand"
          onClick={reloadPage}
        >
          Recharger la page
        </button>
      </div>
    </main>
  );
}
