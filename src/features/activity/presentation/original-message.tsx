import type { OriginalMessage as Original } from "@/features/activity/application/ports";
import { DiscordMessageView } from "@/shared/ui/discord-message-view";

/** Displays a bounded original notification with native disclosure and plain text. */
export function OriginalMessage({
  original,
  time,
}: {
  original: Original;
  time: string;
}) {
  if (original.kind === "relay") {
    return (
      <p className="text-muted">
        Relais a créé ce message à partir de tes notifications.
      </p>
    );
  }
  if (original.kind === "unavailable") {
    return (
      <p className="text-muted">
        Le message d’origine de Dokploy n’est plus disponible.
      </p>
    );
  }
  return (
    <details className="min-w-0 border-t border-line pt-f8">
      <summary className="flex min-h-[44px] cursor-pointer items-center py-f8 text-link">
        Voir le message d’origine de Dokploy
      </summary>
      {original.kind === "embed" ? (
        <div className="min-w-0 [&>div]:border [&>div]:border-line">
          <DiscordMessageView
            message={original.message}
            people={[]}
            time={time}
          />
        </div>
      ) : (
        <div className="grid min-w-0 gap-f8">
          <pre
            dir="auto"
            className="max-h-[320px] min-w-0 max-w-full overflow-auto rounded-f8 bg-raised p-f13 whitespace-pre-wrap [overflow-wrap:anywhere]"
          >
            {original.text}
          </pre>
          {original.truncated && (
            <p className="text-muted">
              Affichage limité aux 20 000 premiers caractères.
            </p>
          )}
        </div>
      )}
    </details>
  );
}
