import type { RuleEditorViewModel } from "@/features/rules/presentation/use-rule-editor";
import { failureMessages } from "@/shared/discord/failure-messages";
import { Button } from "@/shared/ui/button";
import { DiscordMessageView } from "@/shared/ui/discord-message-view";
import { formatTime } from "@/shared/ui/format-time";

const LIST = new Intl.ListFormat("fr");

/** Shows the exact Discord delivery payload built from the current draft. */
export function RulePreview({ model }: { model: RuleEditorViewModel }) {
  const { preview, timeZone, people, draft, destinations } = model;
  const names = destinations
    .filter(({ id }) => draft.destinationIds.includes(String(id)))
    .map(({ name }) => name);
  const time = formatTime({
    timestamp: preview.event.receivedAt.getTime(),
    now: model.now.getTime(),
    timeZone,
  });
  return (
    <section className="grid min-w-0 gap-f13 rounded-f13 border border-line bg-surface p-f13 md:p-f21">
      <h2 className="text-[18px]/[26px] font-semibold">Aperçu dans Discord</h2>
      {preview.message && (
        <DiscordMessageView
          message={preview.message}
          people={people}
          time={time}
        />
      )}
      <p className="wrap-anywhere text-[15px]/[23px] text-muted">
        {names.length
          ? `Partira vers ${LIST.format(names)}.`
          : "Choisis au moins un salon pour envoyer ce message."}
      </p>
      <div className="grid gap-f5">
        <Button
          variant="secondary"
          disabled={
            model.testPending ||
            !names.length ||
            !draft.events.length ||
            !preview.message
          }
          aria-describedby="rule-test-note"
          onClick={() => void model.sendTest()}
        >
          {model.testPending ? "Envoi du test…" : "Envoyer un test"}
        </Button>
        <p id="rule-test-note" className="text-[14px]/[21px] text-muted">
          Les mentions s’affichent, mais le test ne prévient personne.
        </p>
      </div>
      {model.testError && (
        <p className="text-danger" role="alert">
          {model.testError}
        </p>
      )}
      <div
        aria-live="polite"
        className={model.testResults.length ? undefined : "sr-only"}
      >
        {model.testResults.length > 0 && (
          <ul className="grid gap-f5">
            {model.testResults.map(({ id, name, outcome }) => (
              <li
                key={id}
                className={
                  outcome.status === "sent"
                    ? "wrap-anywhere text-success"
                    : "wrap-anywhere text-danger"
                }
              >
                {name ? `${name} : ` : "Salon : "}
                {outcome.status === "sent"
                  ? "Message de test envoyé."
                  : outcome.code === "destination_not_found"
                    ? "Ce salon a été supprimé."
                    : failureMessages[outcome.code].message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
