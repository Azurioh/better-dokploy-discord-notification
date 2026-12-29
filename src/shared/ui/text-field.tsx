import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "id"> & {
  id: string;
  label: string;
  error?: string;
  hideLabel?: boolean;
};

/** Renders a labeled input and links any validation error to it. */
export function TextField({ id, label, error, hideLabel, ...props }: Props) {
  const errorId = `${id}-error`;
  return (
    <div className="flex min-w-0 flex-col gap-f5">
      <label
        className={hideLabel ? "sr-only" : "text-[15px]/[23px] font-semibold"}
        htmlFor={id}
      >
        {label}
      </label>
      <input
        {...props}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className="min-h-[44px] w-full rounded-f8 border border-field-line bg-page px-f13 py-f8 text-base/6 text-ink aria-invalid:border-danger"
      />
      {error && (
        <p id={errorId} role="alert" className="text-[15px]/[23px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
