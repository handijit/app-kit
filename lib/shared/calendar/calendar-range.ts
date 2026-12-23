import {
  addDays,
  DAY_NAMES,
  getIsoWeekday,
  MONTH_NAMES,
} from "@handijitcom/date";

/** What a calendar screen shows at once. */
type CalendarRangeView = "day" | "week" | "month";

/** What a timeline (resources as rows, days as columns) shows at once (7.2). */
type TimelineRangeView = "twoWeeks" | "month";

/** How a calendar screen is laid out: hours down a day, or days across a resource's row. */
type CalendarLayout = "time" | "timeline";

type RangeView = CalendarRangeView | TimelineRangeView;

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

/** How many days each view draws. */
const DAY_COUNTS: Readonly<Record<RangeView, number>> = {
  day: 1,
  week: 7,
  twoWeeks: 14,
  month: 42,
};

/** Monday of the week a day is in. */
const weekStart = (date: string): string =>
  addDays(date, 1 - getIsoWeekday(date));

/** The first day of the range the view shows around `anchor` (a `YYYY-MM-DD`). */
const rangeStart = (view: RangeView, anchor: string): string => {
  if (view === "day") return anchor;
  if (view !== "month") return weekStart(anchor);
  return weekStart(`${anchor.slice(0, 8)}01`);
};

/**
 * The days a calendar draws for a view around `anchor`: the day itself, its week from Monday, or
 * its month in whole weeks (six of them, so the grid keeps its height). `isOff` marks a day off
 * (default Saturday and Sunday; pass the public holidays of `@handijitcom/tr-codes` too).
 * A timeline takes two weeks from Monday, or the month's own days without its neighbours'.
 */
const calendarDays = (
  view: RangeView,
  anchor: string,
  today: string,
  isOff: (date: string) => boolean = (date) => getIsoWeekday(date) >= 6,
  layout: CalendarLayout = "time"
): RangeDay[] => {
  const isOwnMonth = view === "month" && layout === "timeline";
  const start = isOwnMonth
    ? `${anchor.slice(0, 8)}01`
    : rangeStart(view, anchor);
  const count = isOwnMonth
    ? dayOf(addDays(shiftRange("month", anchor, 1), -1))
    : DAY_COUNTS[view];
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

/** The anchor one range before (`-1`) or after (`1`): a day, one or two weeks, a month away. */
const shiftRange = (view: RangeView, anchor: string, delta: number): string => {
  if (view !== "month") return addDays(anchor, DAY_COUNTS[view] * delta);
  const year = Number(anchor.slice(0, 4));
  const month = monthOf(anchor) - 1 + delta;
  // setUTCFullYear, not Date.UTC: that reads the years 0–99 as 1900–1999.
  const target = new Date(0);
  target.setUTCFullYear(year, month, 1);
  return `${String(target.getUTCFullYear()).padStart(4, "0")}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

/**
 * The range's heading: "12 Kasım 2026", "9–15 Kasım 2026", "Kasım 2026"; over the turn of a year
 * each end says its own: "21 Aralık 2026 – 3 Ocak 2027".
 */
const rangeTitle = (view: RangeView, anchor: string): string => {
  const year = anchor.slice(0, 4);
  const month = (date: string): string =>
    MONTH_NAMES[monthOf(date) - 1] as string;
  if (view === "day")
    return `${String(dayOf(anchor))} ${month(anchor)} ${year}`;
  if (view === "month") return `${month(anchor)} ${year}`;
  const first = weekStart(anchor);
  const last = addDays(first, DAY_COUNTS[view] - 1);
  const lastYear = last.slice(0, 4);
  const end = `${String(dayOf(last))} ${month(last)} ${lastYear}`;
  if (monthOf(first) === monthOf(last)) return `${String(dayOf(first))}–${end}`;
  const firstYear = first.slice(0, 4);
  const start = `${String(dayOf(first))} ${month(first)}`;
  return `${start}${firstYear === lastYear ? "" : ` ${firstYear}`} – ${end}`;
};

/** An event as the overlap check reads it: local wall clock text, `YYYY-MM-DDTHH:MM`. */
type TimedEvent = {
  id: string;
  start: string;
  end: string;
  resourceId?: string;
  isCancelled?: boolean;
  /** Preparation, waiting, maintenance: drawn under the events, it overlaps none (7.2). */
  isBackground?: boolean;
};

/** One event on one resource: an event that holds two resources stands in two places. */
type EventPlace = Pick<TimedEvent, "id" | "resourceId">;

/** An event's place as a key: the event and the resource it stands on. */
const eventPlaceKey = ({ id, resourceId }: EventPlace): string =>
  JSON.stringify([id, resourceId ?? null]);

/** The events that overlap another of the same resource, in the order they begin. */
const clashing = (events: readonly TimedEvent[]): TimedEvent[] => {
  const found = new Set<TimedEvent>();
  const rows = new Map<string, TimedEvent[]>();
  for (const event of events) {
    if (event.isCancelled === true || event.isBackground === true) continue;
    const resource = event.resourceId ?? "";
    rows.set(resource, [...(rows.get(resource) ?? []), event]);
  }
  for (const row of rows.values())
    row
      .sort((a, b) => a.start.localeCompare(b.start))
      .forEach((event, index) => {
        for (const other of row.slice(index + 1)) {
          if (other.start >= event.end) break;
          found.add(event);
          found.add(other);
        }
      });
  return [...found];
};

/**
 * The events that overlap another of the same resource (a technician booked twice, a room held by
 * two lessons), by their ids. Cancelled events and background stretches take no time. Wall clock
 * text compares in order.
 */
const overlappingEvents = (events: readonly TimedEvent[]): Set<string> =>
  new Set(clashing(events).map((event) => event.id));

/**
 * `overlappingEvents` by place (`eventPlaceKey`): of an event that holds a person and a room, only
 * the one that is booked twice (7.2).
 */
const overlappingPlaces = (events: readonly TimedEvent[]): Set<string> =>
  new Set(clashing(events).map(eventPlaceKey));

export type {
  CalendarLayout,
  CalendarRangeView,
  EventPlace,
  RangeDay,
  TimedEvent,
  TimelineRangeView,
};
export {
  calendarDays,
  eventPlaceKey,
  overlappingEvents,
  overlappingPlaces,
  rangeStart,
  rangeTitle,
  SHORT_DAY_NAMES,
  shiftRange,
};
