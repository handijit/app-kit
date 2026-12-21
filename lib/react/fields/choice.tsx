import { ChipGroup, SegmentedControl, Select } from "@handijitcom/ui";
import type { ReactElement } from "react";

/** The most choices drawn side by side, and the most drawn as chips (TASARIM: a list after). */
const MAX_SEGMENTS = 4;
const MAX_CHIPS = 7;

/**
 * One choice of a few, drawn by how many there are: segments, chips, then a list. A choice that
 * may still be empty (`mayBeEmpty`) is chips from the start, so it does not change its look when
 * it is made.
 */
const Choice = <T extends string>({
  label,
  options,
  value,
  onChange,
  mayBeEmpty = false,
  ...field
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  mayBeEmpty?: boolean;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}): ReactElement => {
  const list = [...options];
  if (options.length > MAX_CHIPS)
    return (
      <Select<T>
        {...field}
        label={label}
        options={list}
        value={value}
        onChange={onChange}
      />
    );
  if (options.length > MAX_SEGMENTS || mayBeEmpty)
    return (
      <ChipGroup<T>
        {...field}
        label={label}
        options={list}
        value={value}
        // A chip pressed again stays chosen: there is always one answer.
        onChange={(next) => {
          if (next !== null) onChange(next);
        }}
      />
    );
  return (
    <SegmentedControl<T>
      label={label}
      options={list}
      value={value as T}
      onChange={onChange}
    />
  );
};

export { Choice };
