import { useId } from "react";

/** Renders a set of labeled native radio inputs. */
export function RadioGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-wrap gap-x-f21 gap-y-f8">
      <legend className="pb-f5 text-[15px]/[23px] font-semibold">
        {label}
      </legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-[44px] cursor-pointer items-center gap-f8 text-[15px]/[23px]"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="size-[18px] accent-brand [color-scheme:light]"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
