import type { ReactNode } from "react";

type Props = { children: ReactNode; labelledBy: string };

/** Groups a settings section in a named card. */
export function Card({ children, labelledBy }: Props) {
  return (
    <section
      aria-labelledby={labelledBy}
      className="min-w-0 max-w-[800px] rounded-f13 border border-line bg-surface p-f13 md:p-f21"
    >
      {children}
    </section>
  );
}
