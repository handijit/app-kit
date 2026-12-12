import {
  addDays,
  instantToZonedTime,
  zonedTimeToInstant,
} from "@handijitcom/date";

/** When a job runs. Every wall clock is the company's time zone's, never the computer's. */
type JobSchedule =
  /** Every `minutes` while the program is open ("15 dakikada bir"), counted from the last run. */
  | { kind: "every"; minutes: number }
  /** Once a day at `at` (`HH:MM`): a nightly backup, a morning list. */
  | { kind: "daily"; at: string }
  /** At every change of day (00:00): an expiry scan, the day's reminders. */
  | { kind: "day-change" };

const MINUTE_MS = 60_000;
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The most occurrences counted between two instants (a program closed for years counts as this many). */
const MAX_COUNTED = 1000;

/** Throws on a schedule that could never run as meant. */
const checkSchedule = (schedule: JobSchedule): void => {
  if (schedule.kind === "every") {
    if (!Number.isSafeInteger(schedule.minutes) || schedule.minutes < 1)
      throw new RangeError(
        `A job's "every" schedule takes whole minutes from 1, received ${String(schedule.minutes)}`
      );
  } else if (schedule.kind === "daily" && !TIME_OF_DAY.test(schedule.at))
    throw new RangeError(
      `A job's "daily" schedule takes a time of day like "02:30", received "${schedule.at}"`
    );
};

/** The wall clock time a daily schedule fires at. */
const timeOf = (schedule: Exclude<JobSchedule, { kind: "every" }>): string =>
  schedule.kind === "daily" ? schedule.at : "00:00";

/**
 * The instants (epoch ms) at which a schedule fired after `from` (exclusive) and up to `to`
 * (inclusive), oldest first, at most `MAX_COUNTED`. An "every" schedule fires `minutes` after
 * `from`, and again every `minutes`.
 */
const occurrencesBetween = (
  schedule: JobSchedule,
  from: number,
  to: number,
  timeZone: string
): number[] => {
  const found: number[] = [];
  if (to <= from) return found;
  if (schedule.kind === "every") {
    const step = schedule.minutes * MINUTE_MS;
    for (
      let at = from + step;
      at <= to && found.length < MAX_COUNTED;
      at += step
    )
      found.push(at);
    return found;
  }
  const time = timeOf(schedule);
  const last = instantToZonedTime(to, { timeZone }).date;
  for (
    let day = instantToZonedTime(from, { timeZone }).date;
    day <= last && found.length < MAX_COUNTED;
    day = addDays(day, 1)
  ) {
    const at = zonedTimeToInstant(day, time, { timeZone });
    if (at > from && at <= to) found.push(at);
  }
  return found;
};

/** The first instant after `after` at which the schedule fires. */
const nextOccurrence = (
  schedule: JobSchedule,
  after: number,
  timeZone: string
): number => {
  if (schedule.kind === "every") return after + schedule.minutes * MINUTE_MS;
  const time = timeOf(schedule);
  // Today's time if it is still ahead, else tomorrow's (a day the clocks skip it still has one).
  let day = instantToZonedTime(after, { timeZone }).date;
  for (;;) {
    const at = zonedTimeToInstant(day, time, { timeZone });
    if (at > after) return at;
    day = addDays(day, 1);
  }
};

export type { JobSchedule };
export { checkSchedule, nextOccurrence, occurrencesBetween };
