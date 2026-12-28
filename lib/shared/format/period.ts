import { addDays } from "@handijitcom/date";

import { formatDay } from "./format";

/** The days looked at, both included; null leaves that end open, two nulls are every day. */
type Period = { from: string | null; to: string | null };

/** The periods offered by name; two days of the user's own are `custom`. */
type PeriodChoice =
  "today" | "month" | "lastMonth" | "year" | "lastYear" | "all";

/** The choices in the order they are offered. */
const PERIOD_CHOICES: readonly PeriodChoice[] = [
  "today",
  "month",
  "lastMonth",
  "year",
  "lastYear",
  "all",
];

/** Every record there is: how a list and a statement open. */
const EVERY_DAY: Readonly<Period> = Object.freeze({ from: null, to: null });

/** The days of a choice on `today` (the company's day); this month and this year end on it. */
const periodOf = (choice: PeriodChoice, today: string): Period => {
  const year = today.slice(0, 4);
  const month = `${today.slice(0, 7)}-01`;
  switch (choice) {
    case "today":
      return { from: today, to: today };
    case "month":
      return { from: month, to: today };
    case "lastMonth": {
      const to = addDays(month, -1);
      return { from: `${to.slice(0, 7)}-01`, to };
    }
    case "year":
      return { from: `${year}-01-01`, to: today };
    case "lastYear": {
      const to = addDays(`${year}-01-01`, -1);
      return { from: `${to.slice(0, 4)}-01-01`, to };
    }
    default:
      return { ...EVERY_DAY };
  }
};

/** The choice whose days these are; `custom` for the user's own. */
const periodChoiceOf = (
  { from, to }: Period,
  today: string
): PeriodChoice | "custom" =>
  PERIOD_CHOICES.find((choice) => {
    const days = periodOf(choice, today);
    return days.from === from && days.to === to;
  }) ?? "custom";

/** The period as a printout says it: "01.01.2026 – 28.12.2026", "Tüm tarihler". */
const periodText = ({ from, to }: Period): string => {
  if (from !== null && to !== null)
    return from === to
      ? formatDay(from)
      : `${formatDay(from)} – ${formatDay(to)}`;
  if (from !== null) return `${formatDay(from)} ve sonrası`;
  return to === null ? "Tüm tarihler" : `${formatDay(to)} ve öncesi`;
};

/**
 * The period in a file's name (`OutputName`'s `detail`): its days, an open end up to `today`. Without
 * a beginning the day it is read on, as a stock list's is.
 */
const periodFileDetail = ({ from, to }: Period, today: string): string => {
  const end = to ?? today;
  return from === null || from === end ? end : `${from}-${end}`;
};

export type { Period, PeriodChoice };
export {
  EVERY_DAY,
  PERIOD_CHOICES,
  periodChoiceOf,
  periodFileDetail,
  periodOf,
  periodText,
};
