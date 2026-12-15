import {
  calendarDays,
  overlappingEvents,
  rangeTitle,
  SHORT_DAY_NAMES,
  shiftRange,
} from "@handijitcom/app-kit";
import type {
  CalendarRangeView,
  KeyBinding,
  RangeDay,
} from "@handijitcom/app-kit";
import {
  Button,
  IconButton,
  SegmentedControl,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { Calendar } from "@handijitcom/ui/calendar";
import type {
  CalendarBand,
  CalendarEvent,
  CalendarEventChange,
  CalendarResource,
  CalendarSlot,
} from "@handijitcom/ui/calendar";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "react-bootstrap-icons";

import { useShortcuts } from "../../keymap/use-shortcuts";
import { useAppKit } from "../../provider/app-kit-provider";
import { useInCard } from "../../layout/content-card";
import { PatternState } from "../pattern-state";

/** A job waiting for a slot: dragged from the pool onto the calendar. */
type PoolItem = { id: string; title: string; detail?: string };

type CalendarBoardProps = {
  /** The calendar's accessible name ("Ders planı", "Atölye planı"). */
  label: string;
  view: CalendarRangeView;
  onViewChange: (view: CalendarRangeView) => void;
  /** A day of the range on screen (`YYYY-MM-DD`). */
  date: string;
  onDateChange: (date: string) => void;
  /** Today in the company's time zone (`todayIso`). */
  today: string;
  events: readonly CalendarEvent[];
  /** Columns per resource under every day (a technician, a lift, a classroom). */
  resources?: readonly CalendarResource[];
  /** Named stretches of the day ("Sabah", "Öğle", "Akşam"). */
  bands?: readonly CalendarBand[];
  startTime?: string;
  endTime?: string;
  slotMinutes?: number;
  /** A day off besides Saturday and Sunday (a public holiday of `@handijitcom/tr-codes`). */
  isOff?: (date: string) => boolean;
  /** An event moved or stretched (pointer or keyboard). Without it the calendar only shows. */
  onEventChange?: (change: CalendarEventChange) => void;
  onEventOpen?: (id: string) => void;
  onSlotSelect?: (slot: CalendarSlot) => void;
  /** Jobs without a slot, dragged onto the calendar. */
  pool?: readonly PoolItem[];
  /** A pool item dropped on a slot. */
  onPoolDrop?: (id: string, slot: CalendarSlot) => void;
  /** Enter on a pool item: the keyboard's way to place it (the program asks where). */
  onPoolOpen?: (id: string) => void;
  /** Marks overlapping events of one resource in the danger tone (the reason in their title). Default true. */
  showConflicts?: boolean;
  renderEvent?: (event: CalendarEvent) => ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/** The calendar's keys (the grid's own move keys are `@handijitcom/ui/calendar`'s). */
const CALENDAR_KEYS: readonly KeyBinding[] = [
  {
    id: "calendar.today",
    shortcut: "T",
    label: "Bugün",
    group: "Takvim",
    scope: "calendar",
  },
  {
    id: "calendar.previous",
    shortcut: "PageUp",
    label: "Önceki aralık",
    group: "Takvim",
    scope: "calendar",
  },
  {
    id: "calendar.next",
    shortcut: "PageDown",
    label: "Sonraki aralık",
    group: "Takvim",
    scope: "calendar",
  },
  {
    id: "calendar.day",
    shortcut: "D",
    label: "Gün görünümü",
    group: "Takvim",
    scope: "calendar",
  },
  {
    id: "calendar.week",
    shortcut: "W",
    label: "Hafta görünümü",
    group: "Takvim",
    scope: "calendar",
  },
  {
    id: "calendar.month",
    shortcut: "M",
    label: "Ay görünümü",
    group: "Takvim",
    scope: "calendar",
  },
];

/**
 * The `takvim` pattern on `@handijitcom/ui/calendar`: the range's title, today, previous and next
 * (PageUp, PageDown), the day, week and month views (D, W, M), resource columns, the pool of jobs
 * waiting for a slot and the events that overlap marked. The days come from `@handijitcom/tr` in
 * the company's calendar; nothing here converts a time zone. Import `@handijitcom/ui/calendar.css`.
 */
/** How long a moved event rests on the board before its move is handed on (ms). */
const COMMIT_MS = 800;

const CalendarBoard = ({
  label,
  view,
  onViewChange,
  date,
  onDateChange,
  today,
  events,
  resources,
  bands,
  startTime,
  endTime,
  slotMinutes,
  isOff,
  onEventChange,
  onEventOpen,
  onSlotSelect,
  pool = [],
  onPoolDrop,
  onPoolOpen,
  showConflicts = true,
  renderEvent,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: CalendarBoardProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.calendar;
  const poolId = useId();
  const days = useMemo(
    () => calendarDays(view, date, today, isOff),
    [view, date, today, isOff]
  );
  // 4.3.1: a move stands on the board at once and is handed on once it rests (COMMIT_MS), the
  // last place of each event only: a job walked across with Ctrl+→ is not booked to every usta
  // it passes. A board that goes away hands its moves on first.
  const [held, setHeld] = useState<
    Readonly<Record<string, CalendarEventChange>>
  >({});
  const heldRef = useRef(held);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const handedRef = useRef(false);
  const latestChange = useRef(onEventChange);
  useEffect(() => {
    latestChange.current = onEventChange;
  });
  const handOn = (): void => {
    clearTimeout(timer.current);
    const moves = Object.values(heldRef.current);
    if (moves.length === 0) return;
    handedRef.current = true;
    for (const move of moves) latestChange.current?.(move);
  };
  const hold = (change: CalendarEventChange): void => {
    handedRef.current = false;
    heldRef.current = { ...heldRef.current, [change.id]: change };
    setHeld(heldRef.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(handOn, COMMIT_MS);
  };
  // The program's answer (its new events) replaces what the board held.
  useEffect(() => {
    if (!handedRef.current) return;
    handedRef.current = false;
    heldRef.current = {};
    setHeld({});
  }, [events]);
  // Hands on what is held when the board goes away.
  useEffect(() => () => handOn(), []);
  const placed = useMemo(
    () =>
      events.map((event) => {
        const move = held[event.id];
        // A move carries the event's new start, end and resource (none in a plan without them).
        return move === undefined ? event : { ...event, ...move };
      }),
    [events, held]
  );
  const shown = useMemo(() => {
    if (!showConflicts) return placed;
    const clashing = overlappingEvents(placed);
    return placed.map((event) =>
      clashing.has(event.id) ? { ...event, tone: "danger" as const } : event
    );
  }, [placed, showConflicts]);
  // A range has at least one day.
  const first = (days[0] as RangeDay).date;
  const last = (days.at(-1) as RangeDay).date;
  // "Bugün" changes nothing while today's range is the one shown (qa: no button without effect).
  const isTodayShown =
    (calendarDays(view, today, today, isOff)[0] as RangeDay).date === first;
  const inRange = events.some(
    (event) =>
      event.start.slice(0, 10) <= last && event.end.slice(0, 10) >= first
  );

  const onKeyDown = useShortcuts([
    { shortcut: "T", run: () => onDateChange(today) },
    { shortcut: "PageUp", run: () => onDateChange(shiftRange(view, date, -1)) },
    {
      shortcut: "PageDown",
      run: () => onDateChange(shiftRange(view, date, 1)),
    },
    { shortcut: "D", run: () => onViewChange("day") },
    { shortcut: "W", run: () => onViewChange("week") },
    { shortcut: "M", run: () => onViewChange("month") },
  ]);

  const isInCard = useInCard();
  return (
    <div
      className={
        // 4.1 (R2): the bar and the calendar are one card on the page; flat inside a card.
        isInCard ? "hd-calendar-board" : "hd-calendar-board hd-card"
      }
      data-testid={testId}
      onKeyDown={onKeyDown}
    >
      <div className="hd-calendar-board__bar">
        <Button
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          onClick={() => onDateChange(today)}
          disabled={isTodayShown}
          disabledReason={words.todayShown}
        >
          {words.today}
        </Button>
        <IconButton
          icon={<ChevronLeft aria-hidden="true" />}
          label={words.previous}
          size="sm"
          onClick={() => onDateChange(shiftRange(view, date, -1))}
        />
        <IconButton
          icon={<ChevronRight aria-hidden="true" />}
          label={words.next}
          size="sm"
          onClick={() => onDateChange(shiftRange(view, date, 1))}
        />
        <h2 className="hd-calendar-board__title" aria-live="polite">
          {rangeTitle(view, date)}
        </h2>
        <SegmentedControl<CalendarRangeView>
          label={words.view}
          size="sm"
          value={view}
          onChange={onViewChange}
          options={[
            { value: "day", label: words.day },
            { value: "week", label: words.week },
            { value: "month", label: words.month },
          ]}
        />
      </div>
      <div className="hd-calendar-board__body">
        <div className="hd-calendar-board__calendar">
          <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
            {!inRange && (
              <p className="hd-calendar-board__empty">{words.empty}</p>
            )}
            <Calendar
              label={label}
              days={days}
              events={shown}
              view={view === "month" ? "month" : "time"}
              resources={view === "month" ? undefined : resources}
              bands={bands}
              startTime={startTime}
              endTime={endTime}
              slotMinutes={slotMinutes}
              weekdays={SHORT_DAY_NAMES}
              selectedDate={view === "month" ? date : undefined}
              {...(onEventChange === undefined ? {} : { onEventChange: hold })}
              onEventOpen={onEventOpen}
              onSlotSelect={onSlotSelect}
              onDaySelect={(day) => {
                onDateChange(day);
                onViewChange("day");
              }}
              onExternalDrop={
                onPoolDrop === undefined
                  ? undefined
                  : (drop) => {
                      const { data, ...slot } = drop;
                      onPoolDrop(data, slot);
                    }
              }
              renderEvent={renderEvent}
            />
          </PatternState>
        </div>
        {pool.length > 0 && (
          <aside className="hd-calendar-board__pool" aria-labelledby={poolId}>
            <h3 id={poolId} className="hd-calendar-board__pool-title">
              {words.pool}
            </h3>
            <p className="hd-calendar-board__hint">{words.poolHint}</p>
            <ul>
              {pool.map((item) => (
                <li
                  key={item.id}
                  className="hd-calendar-board__job"
                  draggable={onPoolDrop !== undefined}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", item.id);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                >
                  {onPoolOpen === undefined ? (
                    <>
                      <strong>{item.title}</strong>
                      {item.detail !== undefined && <span>{item.detail}</span>}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="hd-calendar-board__job-button"
                      onClick={() => onPoolOpen(item.id)}
                    >
                      <strong>{item.title}</strong>
                      {item.detail !== undefined && <span>{item.detail}</span>}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
};

export type { CalendarBoardProps, PoolItem };
export { CALENDAR_KEYS, CalendarBoard };
