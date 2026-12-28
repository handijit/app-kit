import {
  asKurus,
  asPct2,
  asPrice4,
  asQty4,
  asRate6,
  parseDecimalText,
  SCALE,
} from "@handijitcom/decimal";
import type { Kurus, Pct2, Price4, Qty4, Rate6 } from "@handijitcom/decimal";
import { parseLira } from "@handijitcom/tr";
import { minorUnitOf } from "@handijitcom/tr-codes";

const THOUSANDS_ONLY = /^[-+]?[1-9]\d{0,2}(\.\d{3})+$/;

/**
 * A number as a person types it, the Turkish way ("1.234,5") or the programmer's ("1234.5"), as
 * machine text, or null: with a comma, dots may only group the whole part by three ("12.34,5"
 * and "0.234,5" are null); without one, a dot followed by groups of three groups thousands
 * ("1.250") unless the first group starts with zero ("0.250" is 0,25), any other dot is the
 * point.
 */
const toMachineText = (input: string): string | null => {
  const cleaned = input.replace(/\s/g, "");
  const [whole, fraction, ...more] = cleaned.split(",") as [
    string,
    ...string[],
  ];
  if (fraction === undefined)
    return THOUSANDS_ONLY.test(cleaned) ? cleaned.replace(/\./g, "") : cleaned;
  if (more.length > 0 || fraction.includes(".")) return null;
  if (whole.includes(".") && !THOUSANDS_ONLY.test(whole)) return null;
  return `${whole.replace(/\./g, "")}.${fraction}`;
};

/**
 * Typed text as a safe integer of `scale` decimal places (0–20): "12,5" at 4 → 125000,
 * "1.250" at 4 → 12500000. Read from the digits through `@handijitcom/decimal`, never through a
 * float; digits past the scale round half away from zero. Anything that is not a number, or a
 * value past the safe integers, is null.
 */
const parseDecimal = (input: string, scale: number): number | null => {
  // "" for text that is not a number, so a wrong scale still throws.
  const value = parseDecimalText(toMachineText(input) ?? "", scale)?.value;
  // No negative zero: "-0,0004" is nothing, and formatted it would read "-0".
  return value === undefined ? null : value + 0;
};

const branded =
  <T extends number>(check: (value: number) => T) =>
  (value: number | null): T | null =>
    value === null ? null : check(value);

const toQty4 = branded(asQty4);
const toKurus = branded(asKurus);
const toPrice4 = branded(asPrice4);
const toRate6 = branded(asRate6);
const toPct2 = branded(asPct2);

/** "12,5" → 125000 (`Qty4`); "1.250" → 12500000; invalid → null. */
const parseQuantity = (input: string): Qty4 | null =>
  toQty4(parseDecimal(input, SCALE.qty4));

/** A number whose first group starts with zero and goes on with a dot: "0.250", "₺0.250". */
const ZERO_GROUP = /(?:^|[^\d.,])0\d*\./;

/** An amount whose commas group thousands, on its own or beside its sign: "1,500", "1,500 TL". */
const COMMA_THOUSANDS = /(?<![\d.,])[1-9]\d{0,2}(?:,\d{3})+(?![\d.,])/;

const withoutCommaGroups = (input: string): string =>
  input.replace(COMMA_THOUSANDS, (group) => group.replace(/,/g, ""));

/**
 * "1.234,56" → 123456 (`Kurus`) at `currency`'s minor digits. A lira amount with its sign or
 * "TL" ("₺3.490,50", "3.490,50 TL") is read by tr's `parseLira`; the digits alone keep the data
 * contract's grammar, so "0.250" is 0,25 TL (tr 1.1 would read 250). In a currency of two minor digits a comma before
 * exactly three digits groups thousands, as `MoneyInput` reads it: "1,500" is 1.500 TL.
 */
const parseKurus = (input: string, currency = "TRY"): Kurus | null => {
  const digits = minorUnitOf(currency);
  const amount = digits === 2 ? withoutCommaGroups(input) : input;
  const plain = parseDecimal(amount, digits);
  if (plain !== null || currency !== "TRY" || ZERO_GROUP.test(amount))
    return toKurus(plain);
  return toKurus(parseLira(amount) ?? null);
};

/**
 * "12,3456" → 123456 (`Price4`); invalid → null. A comma before exactly three digits groups
 * thousands, as in an amount: "1,500" is 1.500. "0,125" stays an eighth.
 */
const parsePrice = (input: string): Price4 | null =>
  toPrice4(parseDecimal(withoutCommaGroups(input), SCALE.price4));

/** "34,123456" → 34123456 (`Rate6`); invalid → null. */
const parseRate = (input: string): Rate6 | null =>
  toRate6(parseDecimal(input, SCALE.rate6));

/** "%20", "20" or "20%" → 2000 (`Pct2`); "%12,5" → 1250; invalid → null. */
const parsePct = (input: string): Pct2 | null =>
  toPct2(parseDecimal(input.trim().replace(/^%|%$/g, ""), SCALE.pct2));

export {
  parseDecimal,
  parseKurus,
  parsePct,
  parsePrice,
  parseQuantity,
  parseRate,
};
