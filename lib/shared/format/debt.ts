import type { Kurus } from "@handijitcom/decimal";

import { DEFAULT_LABELS } from "../labels/labels.constants";
import type { TemplateLabels } from "../labels/template-labels";
import { formatMoney } from "./format";

/** What an account owes and how much of it is late, as domain-party's debtors and summary give it. */
type Debt = {
  /** What is owed, above 0, in the minor unit of `currency`. */
  readonly balance: number;
  /** The part of it past its payment day (`overdueAmount`); left out, a late debt is late as a whole. */
  readonly overdueAmount?: number | undefined;
  /** Days the oldest late debt is past its day; 0 when nothing is late. */
  readonly overdueDays: number;
  /** The account's unit (`USD`, `HAS-G`); default TL. */
  readonly currency?: string | undefined;
};
type DebtWords = Pick<
  TemplateLabels["account"],
  "owes" | "owesPartlyLate" | "owesLate" | "late"
>;

/** The sentence of a debt in the two parts a screen colours apart. */
type DebtParts = {
  readonly lateness: "none" | "part" | "whole";
  /** What is owed: "8.625,00 TL borç". */
  readonly owed: string;
  /** The late part, "gecikmiş 2.875,00 TL (2 gün)"; null when none or all of the debt is late. */
  readonly late: string | null;
};

/** An amount that never breaks between its number and its unit. */
const unbroken = (amount: string): string => amount.replaceAll(" ", "\u00a0");

/**
 * The parts of a debt's sentence. A payment not matched yet can leave more late than is owed: then
 * all that is owed is late. The amounts take no suffix: how "USD", "EUR" or a gram of gold is read
 * aloud, and so its suffix, is not one.
 */
const debtParts = (
  { balance, currency, overdueAmount = balance, overdueDays }: Debt,
  words: DebtWords = DEFAULT_LABELS.templates.account
): DebtParts => {
  const owed = unbroken(formatMoney(balance as Kurus, currency));
  if (overdueDays <= 0 || overdueAmount <= 0)
    return { lateness: "none", owed: words.owes(owed), late: null };
  if (overdueAmount >= balance)
    return {
      lateness: "whole",
      owed: words.owesLate(owed, overdueDays),
      late: null,
    };
  return {
    lateness: "part",
    owed: words.owesPartlyLate(owed),
    late: words.late(
      unbroken(formatMoney(overdueAmount as Kurus, currency)),
      overdueDays
    ),
  };
};

/**
 * A debt in one sentence: "8.625,00 TL borç, gecikmiş 2.875,00 TL (2 gün)", "8.625,00 TL borç ·
 * 2 gün gecikti" when all of it is late, "8.625,00 TL borçlu" when none is.
 */
const formatDebt = (debt: Debt, words?: DebtWords): string => {
  const { late, owed } = debtParts(debt, words);
  return late === null ? owed : `${owed}, ${late}`;
};

export type { Debt, DebtParts };
export { debtParts, formatDebt };
