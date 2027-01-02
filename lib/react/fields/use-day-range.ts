import type { DateRangeValue } from "@handijitcom/ui";
import { daysUntil } from "@handijitcom/app-kit";
import { isCalendarDate } from "@handijitcom/data";
import { addDays } from "@handijitcom/date";
import { useRef } from "react";

/** The first day being typed: the range it was entered with, what came of it, and its field. */
type Typing = {
  entered: DateRangeValue;
  last: DateRangeValue;
  field: Element | null;
};

type DayRange = {
  /** The first day's `onChange`. */
  setStart: (start: string) => void;
  /** The last day's `onChange`: what is given by hand counts from then on. */
  setEnd: (end: string) => void;
  /** `onChange` of ui's `DateRange`. */
  setRange: (next: DateRangeValue) => void;
};

type DayRangeOptions = {
  /**
   * What a range keeps when its first day is given. `end` (default): its last day, which is the first day only
   * while that is past it; one day stays one day. `length`: its number of days or nights (a stay).
   */
  keeps?: "end" | "length";
};

/** The day as many days after `start` as the range has; null where it has none to keep, or no such day is. */
const keepLength = (entered: DateRangeValue, start: string): string | null => {
  const days = daysUntil(entered.end, entered.start);
  if (!(days >= 0)) return null;
  try {
    return addDays(start, days);
  } catch {
    // A year on the way, past what the date package counts.
    return entered.end;
  }
};

/** The last day beside a first one; a first day that is none (half typed, 31 February) moves nothing. */
const endOf = (
  entered: DateRangeValue,
  start: string,
  keeps: DayRangeOptions["keeps"]
): string => {
  if (!isCalendarDate(start)) return entered.end;
  const kept = keeps === "length" ? keepLength(entered, start) : null;
  if (kept !== null) return kept;
  const isFollowing = entered.start === entered.end || entered.end < start;
  return isFollowing ? start : entered.end;
};

/** Calls `onLeave` once the focus goes to another part of the window; another window is no leaving. */
const whenLeft = (field: Element, onLeave: () => void): void => {
  const handle = (): void => {
    if (document.activeElement === field) return;
    field.removeEventListener("focusout", handle);
    onLeave();
  };
  field.addEventListener("focusout", handle);
};

/**
 * A first and a last day whose last day goes with the first (8.40). A date is typed part by part and every
 * part is told as a date of its own, so "last = first when the first is past it" kept the farthest day passed
 * on the way: 28.12.2026 typed over 02.01.2027 wrote a leave up to 28.12.2027.
 *
 * What counts is the range the first day's field was entered with. One day: the last follows the first. More
 * days: the last stays, and is the first day only while that is past it, or with `keeps: "length"` the range
 * stays as long as it was. Works with any field that gives its day as text, and with ui's `DateRange`.
 * @example
 * const days = useDayRange({ start: from, end: to }, ({ start, end }) => {
 *   setFrom(start);
 *   setTo(end);
 * });
 * <DateField value={from} onChange={(event) => days.setStart(event.target.value)} />
 * <DateRange value={range} onChange={days.setRange} … />
 */
const useDayRange = (
  range: DateRangeValue,
  onChange: (range: DateRangeValue) => void,
  { keeps = "end" }: DayRangeOptions = {}
): DayRange => {
  const typing = useRef<Typing | null>(null);

  const setStart = (start: string): void => {
    // Null only in a document without a body.
    const field = document.activeElement as Element;
    const now = typing.current;
    const isGoingOn =
      now !== null &&
      now.last.start === range.start &&
      now.last.end === range.end &&
      // Left without a first day it is not done: coming back goes on with it.
      (now.field === field || !isCalendarDate(now.last.start));
    const entered = isGoingOn ? now.entered : range;
    const last = { start, end: endOf(entered, start, keeps) };
    if (now?.field !== field)
      whenLeft(field, () => {
        if (typing.current?.field === field) typing.current.field = null;
      });
    typing.current = { entered, last, field };
    onChange(last);
  };
  const setEnd = (end: string): void => {
    typing.current = null;
    onChange({ start: range.start, end });
  };
  return {
    setStart,
    setEnd,
    setRange: ({ start, end }) => {
      if (start !== range.start) setStart(start);
      else if (end !== range.end) setEnd(end);
    },
  };
};

export type { DayRange, DayRangeOptions };
export { useDayRange };
