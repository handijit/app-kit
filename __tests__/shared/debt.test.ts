import { expect, test } from "vitest";

import { DEFAULT_LABELS, formatDebt } from "../../lib/index";

// One sentence for a debt wherever it is said: how much, and how much of it is late.

/** An amount and its unit, a number and "gün" never part at a line's end. */
const bound = (text: string): string =>
  text.replaceAll(/(?<=\d) (?=TL|USD|EUR|gün)/g, "\u00a0");

const DEBT = { balance: 862_500, overdueAmount: 287_500, overdueDays: 2 };

test.each([
  [{}, "8.625,00 TL borç, gecikmiş 2.875,00 TL (2 gün)"],
  // No suffix on an amount: one sentence for every unit.
  [{ currency: "USD" }, "8.625,00 USD borç, gecikmiş 2.875,00 USD (2 gün)"],
  [{ currency: "EUR" }, "8.625,00 EUR borç, gecikmiş 2.875,00 EUR (2 gün)"],
  [{ overdueAmount: 862_500 }, "8.625,00 TL borç · 2 gün gecikti"],
  [{ overdueAmount: undefined }, "8.625,00 TL borç · 2 gün gecikti"],
  // A payment not matched yet: more is late than is owed.
  [{ overdueAmount: 900_000 }, "8.625,00 TL borç · 2 gün gecikti"],
  [{ overdueAmount: 0, overdueDays: 0 }, "8.625,00 TL borçlu"],
])("%o reads %s", (values, sentence) => {
  expect(formatDebt({ ...DEBT, ...values })).toBe(bound(sentence));
});

test("a gram of gold takes its own unit, and a program its own words", () => {
  expect(formatDebt({ ...DEBT, currency: "HAS-G" })).toMatch(
    /^[\d.,]+\u00a0(.+) borç, gecikmiş [\d.,]+\u00a0\1 \(2\u00a0gün\)$/u
  );
  expect(
    formatDebt(DEBT, {
      ...DEFAULT_LABELS.templates.account,
      late: (amount) => `${amount} late`,
    })
  ).toBe(bound("8.625,00 TL borç, 2.875,00 TL late"));
});
