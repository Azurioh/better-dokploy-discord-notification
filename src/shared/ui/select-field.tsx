import type { ComponentProps } from "react";

type Props = ComponentProps<"select"> & { label: string; error?: string };

/** Renders a select with an accessible label and optional inline error. */
export function SelectField({ label, error, id, children, ...props }: Props) {
  const errorId = `${id}-error`;
  return (
    <>
      <select
        {...props}
        id={id}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className="min-h-[44px] w-full min-w-0 rounded-f8 border border-field-line bg-page px-f13 py-f8 text-base/6 text-ink aria-invalid:border-danger"
      >
        {children}
      </select>
      {error && (
        <p id={errorId} role="alert" className="text-[15px]/[23px] text-danger">
          {error}
        </p>
      )}
    </>
  );
}
