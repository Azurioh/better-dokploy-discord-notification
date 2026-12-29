import { useSendingPause } from "@/features/activity/presentation/use-sending-pause";
import { Button } from "@/shared/ui/button";
import { ConfirmInline } from "@/shared/ui/confirm-inline";

/** Shows the restore pause and the action to abandon restored work. */
export function SendingPausedBanner() {
  const { confirming, setConfirming, abandon } = useSendingPause();
  return (
    <section
      aria-label="Restauration"
      className="grid gap-f13 rounded-f13 border border-danger-line bg-danger-surface p-f13 md:p-f21"
    >
      <div>
        <h2 className="text-[18px]/[26px] font-semibold">Envois en pause</h2>
        <p className="text-[15px]/[23px]">
          Vérifie les salons Discord avant de reprendre les envois.
        </p>
      </div>
      {confirming ? (
        <ConfirmInline
          message="Abandonner tous les envois en attente, y compris ceux des messages encore à traiter ? L’historique sera conservé."
          action="Confirmer l’abandon"
          pending={abandon.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => abandon.mutate()}
        />
      ) : (
        <Button
          className="w-full md:w-fit"
          variant="secondary"
          onClick={() => setConfirming(true)}
        >
          Abandonner les envois en attente
        </Button>
      )}
      {abandon.isSuccess && (
        <p role="status">Les envois en attente ont été abandonnés.</p>
      )}
      {abandon.isError && (
        <p role="alert">Impossible d’abandonner les envois. Réessaie.</p>
      )}
    </section>
  );
}
