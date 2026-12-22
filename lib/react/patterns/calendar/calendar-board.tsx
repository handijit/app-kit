import {
  calendarDays,
  eventPlaceKey,
  overlappingPlaces,
  rangeTitle,
  SHORT_DAY_NAMES,
  shiftRange,
} from "@handijitcom/app-kit";
import type {
  CalendarLayout,
  CalendarRangeView,
  KeyBinding,
  RangeDay,
  TimelineRangeView,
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
import { WriteButton } from "../../read-only/write-button";
import { useInCard } from "../../layout/content-card";
import { PatternState } from "../pattern-state";

/** A job waiting for a slot: dragged from the pool onto the calendar. */
type PoolItem = { id: string; title: string; detail?: string };

/** What every layout of the board takes. */
type BoardProps = {
  /** The calendar's accessible name ("Ders planı", "Atölye planı"). */
  label: string;
  /** A day of the range on screen (`YYYY-MM-DD`). */
  date: string;
  onDateChange: (date: string) => void;
  /** Today in the company's time zone (`todayIso`). */
  today: string;
  events: readonly CalendarEvent[];
  /** A day off besides Saturday and Sunday (a public holiday of `@handijitcom/tr-codes`). */
  isOff?: (date: string) => boolean;
  /** An event moved or stretched (pointer or keyboard). Without it the calendar only shows. */
  onEventChange?: (change: CalendarEventChange) => void;
  onEventOpen?: (id: string) => void;
  /**
   * An empty slot clicked (timeline: an empty day of a row). It is the pointer's way; give
   * `newAction` too, the keyboard's.
   */
  onSlotSelect?: (slot: CalendarSlot) => void;
  /** The board's own "new" button ("Yeni kiralama"), greyed while the program is read-only (7.2). */
  newAction?: { readonly label: string; readonly onSelect: () => void };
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

/** The hours down a day (the default layout), or the month's cells. */
type CalendarBoardProps = BoardProps & {
  layout?: "time";
  view: CalendarRangeView;
  onViewChange: (view: CalendarRangeView) => void;
  /**
   * The views offered (8.1); all three when omitted. One view draws no picker. The key of a view
   * left out does nothing; list the keys with `calendarKeys(views)`.
   */
  views?: readonly CalendarRangeView[];
  /**
   * A day pressed opens something of the program's own (8.10): its list, its record. `onDateChange`
   * is then the arrows', "Bugün"s and the keys' alone, the view stays, and the month marks today
   * instead of `date`, which nobody chose.
   */
  onDayOpen?: (day: string) => void;
  /** Columns per resource under every day (a technician, a lift, a classroom). */
  resources?: readonly CalendarResource[];
  /** Named stretches of the day ("Sabah", "Öğle", "Akşam"). */
  bands?: readonly CalendarBand[];
  startTime?: string;
  endTime?: string;
  slotMinutes?: number;
};

/**
 * Resources as rows over two weeks or a month of days (7.2): vehicles, rooms, cages. An event is
 * one bar over the days it covers; rows stand under their `group`'s heading and are virtualised.
 */
type TimelineBoardProps = BoardProps & {
  layout: "timeline";
  view: TimelineRangeView;
  onViewChange: (view: TimelineRangeView) => void;
  resources: readonly CalendarResource[];
};

/** A move held on the board until it rests, under the place the event came from. */
type HeldMove = {
  readonly change: CalendarEventChange;
  /** Handed to the program, whose answer (its new events) replaces it. */
  readonly isHandedOn: boolean;
};

/** The first keys of the calendar move the range (T, PageUp, PageDown); the rest pick a view. */
const RANGE_KEYS = 3;

const TIME_VIEWS = ["day", "week", "month"] as const;
const TIMELINE_VIEWS = ["twoWeeks", "month"] as const;
const VIEW_SHORTCUTS = {
  day: "D",
  week: "W",
  twoWeeks: "W",
  month: "M",
} as const;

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

/** The keys of a calendar that offers only some views (its `views`), for the shortcut list. */
const calendarKeys = (
  views: readonly CalendarRangeView[]
): readonly KeyBinding[] =>
  CALENDAR_KEYS.filter(
    ({ id }, index) =>
      index < RANGE_KEYS || views.some((view) => id === `calendar.${view}`)
  );

/** The timeline's keys: the calendar's own, with two weeks in place of a day and a week (7.2). */
const TIMELINE_KEYS: readonly KeyBinding[] = [
  ...CALENDAR_KEYS.slice(0, RANGE_KEYS),
  {
    id: "calendar.twoWeeks",
    shortcut: "W",
    label: "2 hafta görünümü",
    group: "Takvim",
    scope: "calendar",
  },
  ...CALENDAR_KEYS.slice(5),
];

/** How long a moved event rests on the board before its move is handed on (ms). */
const COMMIT_MS = 800;

/**
 * The `takvim` pattern on `@handijitcom/ui/calendar`: the range's title, today, previous and next
 * (PageUp, PageDown), the day, week and month views (D, W, M), resource columns, the pool of jobs
 * waiting for a slot and the events that overlap marked. The days come from `@handijitcom/tr` in
 * the company's calendar; nothing here converts a time zone. Import `@handijitcom/ui/calendar.css`.
 * `layout="timeline"` lays the resources as rows over two weeks (W) or a month (M) of days.
 */
const Board = ({
  layout = "time",
  label,
  view,
  onViewChange: changeView,
  views,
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
  onDayOpen,
  newAction,
  pool = [],
  onPoolDrop,
  onPoolOpen,
  showConflicts = true,
  renderEvent,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: BoardProps &
  Omit<
    CalendarBoardProps,
    keyof BoardProps | "layout" | "view" | "onViewChange"
  > & {
    layout?: CalendarLayout;
    view: CalendarRangeView | TimelineRangeView;
    onViewChange: unknown;
  }): ReactElement => {
  const isTimeline = layout === "timeline";
  // The overloads below pair each layout with its views.
  const onViewChange = changeView as (
    next: CalendarRangeView | TimelineRangeView
  ) => void;
  const offered: readonly (CalendarRangeView | TimelineRangeView)[] = isTimeline
    ? TIMELINE_VIEWS
    : TIME_VIEWS.filter((each) => views?.includes(each) ?? true);
  const { labels } = useAppKit();
  const words = labels.calendar;
  const poolId = useId();
  const days = useMemo(
    () => calendarDays(view, date, today, isOff, layout),
    [view, date, today, isOff, layout]
  );
  // 4.3.1: a move stands on the board at once and is handed on once it rests (COMMIT_MS), the
  // last place of each event only: a job walked across with Ctrl+→ is not booked to every usta
  // it passes. A board that goes away hands its moves on first. A move is kept under the place
  // its event came from (7.2): an event on a person and a room moves the one that was moved.
  const [held, setHeld] = useState<ReadonlyMap<string, HeldMove>>(new Map());
  const heldRef = useRef(held);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestChange = useRef(onEventChange);
  useEffect(() => {
    latestChange.current = onEventChange;
  });
  const keep = (next: ReadonlyMap<string, HeldMove>): void => {
    heldRef.current = next;
    setHeld(next);
  };
  const handOn = (): void => {
    clearTimeout(timer.current);
    const waiting = [...heldRef.current.values()].filter(
      (move) => !move.isHandedOn
    );
    heldRef.current = new Map(
      [...heldRef.current].map(([key, { change }]) => [
        key,
        { change, isHandedOn: true },
      ])
    );
    for (const { change } of waiting) latestChange.current?.(change);
  };
  const hold = (change: CalendarEventChange): void => {
    const from = eventPlaceKey({
      id: change.id,
      ...(change.fromResourceId === undefined
        ? {}
        : { resourceId: change.fromResourceId }),
    });
    // An event walked further is still the one that left its first place.
    const [origin, walked] = [...heldRef.current].find(
      ([, move]) => eventPlaceKey(move.change) === from
    ) ?? [from, undefined];
    const { fromResourceId } =
      walked === undefined || walked.isHandedOn ? change : walked.change;
    keep(
      new Map(heldRef.current).set(origin, {
        change:
          fromResourceId === undefined ? change : { ...change, fromResourceId },
        isHandedOn: false,
      })
    );
    clearTimeout(timer.current);
    timer.current = setTimeout(handOn, COMMIT_MS);
  };
  // The program's answer (its new events) replaces what the board handed on.
  useEffect(() => {
    if (![...heldRef.current.values()].some((move) => move.isHandedOn)) return;
    keep(new Map([...heldRef.current].filter(([, move]) => !move.isHandedOn)));
  }, [events]);
  // Hands on what is held when the board goes away.
  useEffect(() => () => handOn(), []);
  const placed = useMemo(
    () =>
      events.map((event) => {
        const move = held.get(eventPlaceKey(event));
        if (move === undefined) return event;
        // A move carries the event's new start, end and resource (none in a plan without them).
        const { start, end, resourceId } = move.change;
        return {
          ...event,
          start,
          end,
          ...(resourceId === undefined ? {} : { resourceId }),
        };
      }),
    [events, held]
  );
  const shown = useMemo(() => {
    if (!showConflicts) return placed;
    const clashing = overlappingPlaces(placed);
    return placed.map((event) =>
      event.isBackground !== true && clashing.has(eventPlaceKey(event))
        ? { ...event, tone: "danger" as const }
        : event
    );
  }, [placed, showConflicts]);
  // A range has at least one day.
  const first = (days[0] as RangeDay).date;
  const last = (days.at(-1) as RangeDay).date;
  // "Bugün" changes nothing while today's range is the one shown (qa: no button without effect).
  const isTodayShown =
    (calendarDays(view, today, today, isOff, layout)[0] as RangeDay).date ===
    first;
  const isMonthGrid = view === "month" && !isTimeline;
  // A month whose days open something marks today alone, and only in its own month.
  const markedToday = isTodayShown ? today : undefined;
  const marked = onDayOpen === undefined ? date : markedToday;
  // The keys turn the month from a day of it; when that day goes, the month's first takes the focus.
  const calendarRef = useRef<HTMLDivElement>(null);
  const isTurnedInside = useRef(false);
  const turnTo = (next: string): void => {
    isTurnedInside.current =
      calendarRef.current?.contains(document.activeElement) === true;
    onDateChange(next);
  };
  const landing = days.find(({ isOutside }) => !isOutside)?.label;
  const isLanding = isMonthGrid && onDayOpen !== undefined;
  useEffect(() => {
    const calendar = calendarRef.current;
    if (!isTurnedInside.current) return;
    isTurnedInside.current = false;
    if (isLanding && calendar?.contains(document.activeElement) === false)
      calendar
        .querySelector<HTMLElement>(`button[aria-label="${String(landing)}"]`)
        ?.focus();
  }, [first, isLanding, landing]);
  const inRange = events.some(
    (event) =>
      event.start.slice(0, 10) <= last && event.end.slice(0, 10) >= first
  );

  const onKeyDown = useShortcuts([
    { shortcut: "T", run: () => turnTo(today) },
    { shortcut: "PageUp", run: () => turnTo(shiftRange(view, date, -1)) },
    { shortcut: "PageDown", run: () => turnTo(shiftRange(view, date, 1)) },
    ...offered.map((each) => ({
      shortcut: VIEW_SHORTCUTS[each],
      run: () => onViewChange(each),
    })),
  ]);

  const isInCard = useInCard();
  return (
    <div
      className={
        // 4.1: the bar and the calendar are one card on the page; flat inside a card.
        `hd-calendar-board${isInCard ? "" : " hd-card"}${isTimeline ? ` hd-calendar-board--${view}` : ""}`
      }
      data-testid={testId}
      onKeyDown={onKeyDown}
    >
      <div className="hd-calendar-board__bar">
        <Button
          type="button"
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
        {offered.length > 1 && (
          <SegmentedControl<CalendarRangeView | TimelineRangeView>
            label={words.view}
            size="sm"
            value={view}
            onChange={onViewChange}
            options={offered.map((each) => ({
              value: each,
              label: words[each],
            }))}
          />
        )}
        {newAction !== undefined && (
          <WriteButton
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={newAction.onSelect}
          >
            {newAction.label}
          </WriteButton>
        )}
      </div>
      <div className="hd-calendar-board__body">
        <div ref={calendarRef} className="hd-calendar-board__calendar">
          <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
            {!inRange && (
              <p className="hd-calendar-board__empty">{words.empty}</p>
            )}
            <Calendar
              label={label}
              days={days}
              events={shown}
              view={
                isTimeline ? "timeline" : view === "month" ? "month" : "time"
              }
              resources={isMonthGrid ? undefined : resources}
              bands={bands}
              startTime={startTime}
              endTime={endTime}
              slotMinutes={slotMinutes}
              weekdays={SHORT_DAY_NAMES}
              selectedDate={isMonthGrid ? marked : undefined}
              {...(onEventChange === undefined ? {} : { onEventChange: hold })}
              onEventOpen={onEventOpen}
              onSlotSelect={onSlotSelect}
              onDaySelect={(day) => {
                if (onDayOpen !== undefined) {
                  onDayOpen(day);
                  return;
                }
                onDateChange(day);
                // The closest view offered; a month alone only marks the day.
                const [closest] = offered;
                if (closest !== undefined && closest !== view)
                  onViewChange(closest);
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

/** Each layout with its own views; the time layout last, so `ComponentProps` reads it. */
const CalendarBoard = Board as {
  (props: TimelineBoardProps): ReactElement;
  (props: CalendarBoardProps): ReactElement;
};

export type { CalendarBoardProps, PoolItem, TimelineBoardProps };
export { CALENDAR_KEYS, CalendarBoard, calendarKeys, TIMELINE_KEYS };
