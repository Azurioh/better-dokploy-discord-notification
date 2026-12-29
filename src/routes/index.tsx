import { createFileRoute } from "@tanstack/react-router";

/** Displays the Relais introduction. */
export const Route = createFileRoute("/")({ component: HomePage });

function HomePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-f13 py-f21">
      <div className="flex w-full max-w-[23.5625rem] flex-col gap-f5">
        <h1 className="text-[2.125rem]/[2.625rem] font-bold">Relais</h1>
        <p className="text-[0.9375rem]/[1.4375rem] text-muted">
          Reçoit les messages de Dokploy et les envoie dans tes salons Discord.
        </p>
      </div>
    </main>
  );
}
