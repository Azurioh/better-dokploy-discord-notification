import { useEffect, useRef } from "react";
import { Button } from "@/shared/ui/button";

type Props = {
  message: string;
  action: string;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks for confirmation in place and moves focus to the cancel action. */
export function ConfirmInline({
  message,
  action,
  pending,
  onConfirm,
  onCancel,
}: Props) {
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancel.current?.focus();
  }, []);

  return (
    <div
      className="flex flex-col gap-f13 rounded-f8 border border-danger-line bg-danger-surface p-f13"
      aria-busy={pending}
    >
      <p className="text-[15px]/[23px]">{message}</p>
      <div className="flex flex-wrap gap-f8">
        <Button
          ref={cancel}
          variant="secondary"
          disabled={pending}
          onClick={onCancel}
        >
          Annuler
        </Button>
        <Button variant="primary" disabled={pending} onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </div>
  );
}
