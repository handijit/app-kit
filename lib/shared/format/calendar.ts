import { isCalendarDate, isInstant } from "@handijitcom/data";
import { daysBetween, instantToZonedTime } from "@handijitcom/date";

/** The time zone of a company that has not set one (data contract §5.2). */
const DEFAULT_TIME_ZONE = "Europe/Istanbul";

/**
 * Today, or the day of `time`, in the company's time zone, as `YYYY-MM-DD`. The computer's own
 * time zone plays no part (data contract §5.2): at 01:30 in Istanbul it is already the next day
 * even on a computer set to London. `time` is an instant (`2026-11-12T07:05:31.123Z`), epoch
 * milliseconds or a `Date`; anything else, a calendar day too, is a `RangeError`.
 */
const todayIso = (
  time: string | number | Date = Date.now(),
  timeZone: string = DEFAULT_TIME_ZONE
): string => {
  if (typeof time === "string" && !isInstant(time)) {
    throw new RangeError(`todayIso: expected an instant, received "${time}"`);
  }
  return dayIn(typeof time === "string" ? Date.parse(time) : time, timeZone);
};

/** The day of `moment` in `timeZone` as `YYYY-MM-DD`, through `@handijitcom/date` (which throws). */
const dayIn = (moment: number | Date, timeZone: string): string =>
  instantToZonedTime(moment, { timeZone }).date;

/** As `dayIn`, but null for a time the date package does not write (not a time, before 0001, after 9999). */
const zonedDay = (time: number, timeZone: string): string | null => {
  try {
    return dayIn(time, timeZone);
  } catch {
    return null;
  }
};

/** Days from `today` to a calendar day (negative: in the past); NaN when either is not one. */
const daysUntil = (iso: string, today: string = todayIso()): number => {
  if (!isCalendarDate(iso) || !isCalendarDate(today)) return Number.NaN;
  try {
    return daysBetween(today, iso);
  } catch {
    // The year 0000, which the date package does not count.
    return Number.NaN;
  }
};

export { DEFAULT_TIME_ZONE, daysUntil, todayIso, zonedDay };
