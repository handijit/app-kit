import { ScaledInput } from "@handijitcom/ui";
import type { ComponentProps, ReactElement } from "react";

type WholeNumberInputProps = Omit<
  ComponentProps<typeof ScaledInput>,
  "value" | "onChange" | "scaleDigits" | "suffix"
> & {
  /** The number as the screen keeps it: its digits ("48250"), "" for none. */
  value: string;
  onChange: (value: string) => void;
  /** After the number ("km"). */
  unit?: string;
};

/**
 * A whole number the user types: "48.250" at rest, plain while typed (ui's `ScaledInput` at scale
 * 0), held as the text a form keeps. For a quantity, never a code: a code is an `Input`.
 */
const WholeNumberInput = ({
  value,
  onChange,
  unit,
  ...rest
}: WholeNumberInputProps): ReactElement => {
  const digits = value.replace(/\./g, "");
  return (
    <ScaledInput
      {...rest}
      scaleDigits={0}
      value={/^\d+$/.test(digits) ? Number(digits) : null}
      onChange={(next) => onChange(next === null ? "" : String(next))}
      {...(unit === undefined ? {} : { suffix: unit })}
    />
  );
};

export type { WholeNumberInputProps };
export { WholeNumberInput };
