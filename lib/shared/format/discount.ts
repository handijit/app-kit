import type { Kurus, Pct2 } from "@handijitcom/decimal";

import { DEFAULT_LABELS } from "../labels/labels.constants";
import type { TemplateLabels } from "../labels/template-labels";
import { formatKurus, formatPct } from "./format";
import { parseKurus, parsePct } from "./parse-decimal";

/**
 * A discount on the whole of a job or a document (8.32), as it was said: an amount stays, a share
 * follows the lines. The shape domain-commercial-document's `documentDiscount` takes; what it
 * comes to and its upper bound are the engine's.
 */
type Discount = { readonly amount: Kurus } | { readonly rate: Pct2 };

type DiscountWords = TemplateLabels["discount"];

const WHOLE = 100_00;

/**
 * What a person types as a discount: "250" and "1,500" (1.500 TL) are amounts, "%10" and "10%" a
 * share. Blank and zero are no discount. What `EditableGrid`'s `edit.parse` answers with.
 */
const parseDiscount = (
  text: string,
  words: DiscountWords = DEFAULT_LABELS.templates.discount
): { value: Discount | null } | { error: string } => {
  if (text.trim() === "") return { value: null };
  const isShare = text.includes("%");
  const value = isShare ? parsePct(text) : parseKurus(text);
  if (value === null) return { error: words.unreadable };
  if (value < 0) return { error: words.negative };
  if (isShare && value > WHOLE) return { error: words.tooLarge };
  if (value === 0) return { value: null };
  return {
    value: isShare ? { rate: value as Pct2 } : { amount: value as Kurus },
  };
};

/** A discount as its cell and its field write it, and as it is typed: "250,00", "%10"; "" for none. */
const discountText = (discount: Discount | null | undefined): string => {
  if (discount === null || discount === undefined) return "";
  return "rate" in discount
    ? formatPct(discount.rate)
    : formatKurus(discount.amount);
};

/** The name of a discount's line on a document: "İskonto", "İskonto (%10)" for a share. */
const discountName = (
  discount: Discount | null | undefined,
  { name }: Pick<DiscountWords, "name"> = DEFAULT_LABELS.templates.discount
): string =>
  discount !== null && discount !== undefined && "rate" in discount
    ? `${name} (${formatPct(discount.rate)})`
    : name;

export type { Discount, DiscountWords };
export { discountName, discountText, parseDiscount };
