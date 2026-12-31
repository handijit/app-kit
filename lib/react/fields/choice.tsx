import { ChipGroup, Select } from "@handijitcom/ui";
import type { ReactElement } from "react";

/** The most choices drawn side by side (TASARIM: a list after). */
const MAX_CHIPS = 7;

/** One choice of a few under a `Field`'s label: chips, then a list. It may still be empty. */
const Choice = <T extends string>({
  label,
  options,
  value,
  onChange,
  ...field
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
}): ReactElement =>
  options.length > MAX_CHIPS ? (
    <Select<T>
      {...field}
      label={label}
      options={[...options]}
      value={value}
      onChange={onChange}
    />
  ) : (
    <ChipGroup<T>
      {...field}
      label={label}
      options={[...options]}
      value={value}
      // A chip pressed again stays chosen: there is always one answer.
      onChange={(next) => {
        if (next !== null) onChange(next);
      }}
    />
  );

export { Choice };
