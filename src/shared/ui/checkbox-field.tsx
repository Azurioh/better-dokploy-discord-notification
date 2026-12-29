import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<"input">, "type"> & {
  children: ReactNode;
  inline?: boolean;
};

/** Renders a checkbox with an accessible full-size label. */
export function CheckboxField({ children, inline, ...props }: Props) {
  return (
    <label
      className={
        inline
          ? "flex min-h-[44px] cursor-pointer items-center gap-f13 text-[15px]/[23px] text-ink"
          : "flex min-h-[44px] min-w-[55px] cursor-pointer flex-col items-center justify-center gap-f3 text-[14px]/[21px] text-muted md:flex-row md:gap-f8"
      }
    >
      <input
        {...props}
        type="checkbox"
        className="size-[20px] shrink-0 [color-scheme:light] accent-brand"
      />
      {children}
    </label>
  );
}
