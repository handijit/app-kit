import {
  addDays,
  DAY_NAMES,
  getIsoWeekday,
  MONTH_NAMES,
} from "@handijitcom/date";

/** What a calendar screen shows at once. */
type CalendarRangeView = "day" | "week" | "month";

/** A day of the drawn range, in the shape `@handijitcom/ui/calendar` draws (`CalendarDay`). */
type RangeDay = {
  date: string;
  label: string;
  shortLabel: string;
  isToday: boolean;
  isOff: boolean;
  isOutside: boolean;
};

/** The weekdays' short names, Monday first, as Turkish calendars write them. */
const SHORT_DAY_NAMES = [
  "Pzt",
  "Sal",
  "Çar",
  "Per",
  "Cum",
  "Cmt",
  "Paz",
] as const;

const monthOf = (date: string): number => Number(date.slice(5, 7));
const dayOf = (date: string): number => Number(date.slice(8, 10));

/** Monday of the week a day is in. */
const weekStart = (date: string): string =>
  addDays(date, 1 - getIsoWeekday(date));

/** The first day of the range the view shows around `anchor` (a `YYYY-MM-DD`). */
const rangeStart = (view: CalendarRangeView, anchor: string): string => {
  if (view === "day") return anchor;
  if (view === "week") return weekStart(anchor);
  return weekStart(`${anchor.slice(0, 8)}01`);
};

/**
 * The days a calendar draws for a view around `anchor`: the day itself, its week from Monday, or
 * its month in whole weeks (six of them, so the grid keeps its height). `isOff` marks a day off
 * (default Saturday and Sunday; pass the public holidays of `@handijitcom/tr-codes` too).
 */
const calendarDays = (
  view: CalendarRangeView,
  anchor: string,
  today: string,
  isOff: (date: string) => boolean = (date) => getIsoWeekday(date) >= 6
): RangeDay[] => {
  const count = view === "day" ? 1 : view === "week" ? 7 : 42;
  const start = rangeStart(view, anchor);
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(start, index);
    const weekdayIndex = getIsoWeekday(date) - 1;
    const weekday = DAY_NAMES[weekdayIndex] as string;
    const day = String(dayOf(date));
    return {
      date,
      label: `${weekday} ${day} ${MONTH_NAMES[monthOf(date) - 1] as string}`,
      shortLabel:
        view === "month"
          ? day
          : `${SHORT_DAY_NAMES[weekdayIndex] as string} ${day}`,
      isToday: date === today,
      isOff: isOff(date),
      isOutside: view === "month" && monthOf(date) !== monthOf(anchor),
    };
  });
};

/** The anchor one range before (`-1`) or after (`1`): a day, a week or a month away. */
const shiftRange = (
  view: CalendarRangeView,
  anchor: string,
  delta: number
): string => {
  if (view === "day") return addDays(anchor, delta);
  if (view === "week") return addDays(anchor, 7 * delta);
  const year = Number(anchor.slice(0, 4));
  const month = monthOf(anchor) - 1 + delta;
  // setUTCFullYear, not Date.UTC: that reads the years 0–99 as 1900–1999.
  const target = new Date(0);
  target.setUTCFullYear(year, month, 1);
  return `${String(target.getUTCFullYear()).padStart(4, "0")}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

/** The range's heading: "12 Kasım 2026", "9–15 Kasım 2026", "Kasım 2026". */
const rangeTitle = (view: CalendarRangeView, anchor: string): string => {
  const year = anchor.slice(0, 4);
  const month = (date: string): string =>
    MONTH_NAMES[monthOf(date) - 1] as string;
  if (view === "day")
    return `${String(dayOf(anchor))} ${month(anchor)} ${year}`;
  if (view === "month") return `${month(anchor)} ${year}`;
  const first = weekStart(anchor);
  const last = addDays(first, 6);
  return monthOf(first) === monthOf(last)
    ? `${String(dayOf(first))}–${String(dayOf(last))} ${month(last)} ${last.slice(0, 4)}`
    : `${String(dayOf(first))} ${month(first)} – ${String(dayOf(last))} ${month(last)} ${last.slice(0, 4)}`;
};

/** An event as the overlap check reads it: local wall clock text, `YYYY-MM-DDTHH:MM`. */
type TimedEvent = {
  id: string;
  start: string;
  end: string;
  resourceId?: string;
  isCancelled?: boolean;
};

/**
 * The events that overlap another of the same resource (a technician booked twice, a room held by
 * two lessons). Cancelled events take no time. Wall clock text compares in order.
 */
const overlappingEvents = (events: readonly TimedEvent[]): Set<string> => {
  const found = new Set<string>();
  const live = events
    .filter((event) => event.isCancelled !== true)
    .sort((a, b) => a.start.localeCompare(b.start));
  live.forEach((event, index) => {
    for (const other of live.slice(index + 1)) {
      if (other.start >= event.end) break;
      if ((other.resourceId ?? "") === (event.resourceId ?? "")) {
        found.add(event.id);
        found.add(other.id);
      }
    }
  });
  return found;
};

export type { CalendarRangeView, RangeDay, TimedEvent };
export {
  calendarDays,
  overlappingEvents,
  rangeStart,
  rangeTitle,
  SHORT_DAY_NAMES,
  shiftRange,
};
