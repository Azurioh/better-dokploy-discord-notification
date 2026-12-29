import type { ReactNode } from "react";

/** Explains an empty list and offers a route to its first item. */
export function EmptyState({
  message,
  action,
}: {
  message: string;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-f13 border-t border-line pt-f21">
      <p className="text-[15px]/[23px] text-muted">{message}</p>
      {action}
    </div>
  );
}
