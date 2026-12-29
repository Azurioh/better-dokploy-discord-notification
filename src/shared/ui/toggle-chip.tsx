import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & { pressed: boolean };

/** Renders a labeled multi-select toggle with an accessible pressed state. */
export function ToggleChip({ pressed, className = "", ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      aria-pressed={pressed}
      className={`min-h-[44px] min-w-[44px] max-w-full cursor-pointer rounded-f8 border border-field-line px-f13 py-f8 text-[15px]/[20px] font-medium wrap-anywhere aria-pressed:border-selected-line aria-pressed:bg-selected ${className}`}
    />
  );
}
