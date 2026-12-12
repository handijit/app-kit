import { rescale, toDecimalText } from "@handijitcom/decimal";

/** The characters a locale writes a number with. */
type NumberSeparators = {
  /** Between groups of three digits: "." in Turkish. */
  group: string;
  /** Before the fraction: "," in Turkish. */
  decimal: string;
  /** Before a negative number. */
  minus: string;
};

/** The digits and the sign of a scaled value, as its locale writes them. */
type NumberText = {
  /** The digits with their separators, without a sign. */
  digits: string;
  /** Whether the shown value is below zero (a value that rounds to zero is not). */
  isNegative: boolean;
};

const partOf = (
  parts: readonly Intl.NumberFormatPart[],
  type: Intl.NumberFormatPartTypes,
  fallback: string
): string => parts.find((part) => part.type === type)?.value ?? fallback;

/** The separators of `locale`, read from Intl; the programmer's ones where Intl has none. */
const separatorsOf = (
  locale: string,
  read: (locale: string) => readonly Intl.NumberFormatPart[] = (tag) =>
    new Intl.NumberFormat(tag, { useGrouping: true }).formatToParts(
      -1_234_567.8
    )
): NumberSeparators => {
  const parts = read(locale);
  return {
    group: partOf(parts, "group", ","),
    decimal: partOf(parts, "decimal", "."),
    minus: partOf(parts, "minusSign", "-"),
  };
};

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

/**
 * A safe integer at `scale` as the digits a person reads: rounded once, half away from zero,
 * to `maxDecimals`, trailing zeros dropped down to `minDecimals`, grouped by three. Exact for
 * every safe integer: the digits come from `@handijitcom/decimal`'s text, never from a float.
 */
const scaledText = (
  value: number,
  scale: number,
  minDecimals: number,
  maxDecimals: number,
  separators: NumberSeparators
): NumberText => {
  const text = toDecimalText(rescale(value, scale, maxDecimals), maxDecimals, {
    minFractionDigits: Math.min(minDecimals, maxDecimals),
  });
  const isNegative = text.startsWith("-");
  const [whole = "", fraction] = (isNegative ? text.slice(1) : text).split(".");
  const grouped = whole.replace(THOUSANDS, separators.group);
  return {
    digits:
      fraction === undefined
        ? grouped
        : `${grouped}${separators.decimal}${fraction}`,
    isNegative,
  };
};

/** The text with its sign: "-1.234,5". */
const signed = (
  { digits, isNegative }: NumberText,
  separators: NumberSeparators
): string => (isNegative ? `${separators.minus}${digits}` : digits);

export type { NumberSeparators, NumberText };
export { scaledText, separatorsOf, signed };
