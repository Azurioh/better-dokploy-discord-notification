import { useEffect, useRef, useState } from "react";
import type { useConnection } from "@/features/intake/presentation/use-connection";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { ConfirmInline } from "@/shared/ui/confirm-inline";

const HEADING = "replacement-heading";
const ACTION = "Créer une nouvelle adresse";

type Props = Pick<ReturnType<typeof useConnection>, "replacement"> & {
  copying: boolean;
};

/** Allows the owner to revoke and replace their intake address. */
export function ReplaceAddressCard({ copying, replacement }: Props) {
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!confirming && restoreFocus.current) {
      trigger.current?.focus();
      restoreFocus.current = false;
    }
  }, [confirming]);

  function closeConfirmation() {
    restoreFocus.current = true;
    setConfirming(false);
  }

  return (
    <Card labelledBy={HEADING}>
      <div className="flex flex-wrap items-center justify-between gap-f13">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-f3">
          <h2 id={HEADING} className="text-[18px]/[26px] font-semibold">
            L’adresse a fuité ?
          </h2>
          <p className="text-[15px]/[23px] text-muted">
            Crée-en une nouvelle. L’ancienne cesse aussitôt de fonctionner et
            devra être remplacée dans Dokploy.
          </p>
        </div>
        {!confirming && (
          <Button
            ref={trigger}
            variant="secondary"
            className="w-full md:w-auto"
            disabled={copying}
            onClick={() => {
              replacement.reset();
              setConfirming(true);
            }}
          >
            {ACTION}
          </Button>
        )}
      </div>
      {confirming && (
        <div className="mt-f13">
          <ConfirmInline
            message="L’ancienne adresse cessera de fonctionner aussitôt. Remplace-la dans Dokploy."
            action={replacement.isPending ? "Création en cours…" : ACTION}
            pending={replacement.isPending || copying}
            onCancel={closeConfirmation}
            onConfirm={() =>
              replacement.mutate(undefined, { onSuccess: closeConfirmation })
            }
          />
        </div>
      )}
      {replacement.isError && (
        <p role="alert" className="mt-f8 text-[15px]/[23px] text-danger">
          Impossible de créer une nouvelle adresse. Réessaie.
        </p>
      )}
      {replacement.isSuccess && (
        <p role="status" className="mt-f8 text-[15px]/[23px] text-success">
          Nouvelle adresse créée. Copie-la et remplace l’ancienne dans Dokploy.
        </p>
      )}
    </Card>
  );
}
