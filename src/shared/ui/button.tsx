import type { ComponentProps } from "react";

const BASE =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-f8 whitespace-nowrap rounded-f8 px-f21 py-f8 text-[15px]/[20px] font-semibold disabled:cursor-wait disabled:opacity-70";
const VARIANTS = {
  primary: "border border-brand bg-brand text-on-brand",
  secondary: "border border-line bg-raised text-ink",
  option:
    "border border-field-line text-ink aria-pressed:border-selected-line aria-pressed:bg-selected",
  quiet: "text-muted",
};

type Props = ComponentProps<"button"> & { variant: keyof typeof VARIANTS };

/** Renders a labeled action with a minimum 44-pixel target. */
export function Button({ variant, className, ...props }: Props) {
  return (
    <button
      type="button"
      className={`${BASE} ${VARIANTS[variant]} ${className ?? ""}`}
      {...props}
    />
  );
}
