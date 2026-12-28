import { act, fireEvent, screen, within } from "@testing-library/react";
import type {
  CalendarRangeView,
  TimelineRangeView,
} from "@handijitcom/app-kit";
import type { CalendarEvent } from "@handijitcom/ui/calendar";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  CALENDAR_KEYS,
  CalendarBoard,
  calendarKeys,
  ContentCard,
  ReadOnlyProvider,
  TIMELINE_KEYS,
} from "../../lib/react";
import type { CalendarBoardProps, TimelineBoardProps } from "../../lib/react";
import { cpuMs } from "../support/cpu";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const EVENTS: CalendarEvent[] = [
  {
    id: "e1",
    title: "Fren bakımı",
    start: "2026-12-09T09:00",
    end: "2026-12-09T10:00",
    resourceId: "lift1",
  },
  {
    id: "e2",
    title: "Yağ değişimi",
    start: "2026-12-09T09:30",
    end: "2026-12-09T10:30",
    resourceId: "lift1",
  },
  {
    id: "e3",
    title: "Lastik",
    start: "2026-12-10T11:00",
    end: "2026-12-10T12:00",
    resourceId: "lift2",
  },
];

const RESOURCES = [
  { id: "lift1", label: "Lift 1" },
  { id: "lift2", label: "Lift 2" },
];

type Props = Partial<CalendarBoardProps> & {
  onView?: (view: CalendarRangeView) => void;
  onDate?: (date: string) => void;
};

/** A plan that keeps its view and day, as a program does. */
const Plan = ({ onView, onDate, ...props }: Props): ReactElement => {
  const [view, setView] = useState<CalendarRangeView>(props.view ?? "week");
  const [date, setDate] = useState(props.date ?? "2026-12-09");
  return (
    <CalendarBoard
      label="Atölye planı"
      today="2026-12-09"
      events={EVENTS}
      resources={RESOURCES}
      startTime="08:00"
      endTime="18:00"
      testId="plan"
      {...props}
      view={view}
      date={date}
      onViewChange={(next) => {
        onView?.(next);
        setView(next);
      }}
      onDateChange={(next) => {
        onDate?.(next);
        setDate(next);
      }}
    />
  );
};

const title = (): string =>
  document.querySelector(".hd-calendar-board__title")?.textContent ?? "";
const root = (): HTMLElement => screen.getByTestId("plan");
const press = (key: string, init: Partial<KeyboardEventInit> = {}): boolean =>
  fireEvent.keyDown(root(), { key, ...init });
const eventButton = (name: RegExp): HTMLElement =>
  screen
    .getAllByRole("button")
    .find((button) => name.test(button.textContent)) as HTMLElement;

/** A drag's data, as the browser carries it between dragstart and drop. */
const transfer = (): DataTransfer => {
  const data = new Map<string, string>();
  return {
    effectAllowed: "none",
    dropEffect: "none",
    setData: (type: string, value: string) => {
      data.set(type, value);
    },
    getData: (type: string) => data.get(type) ?? "",
  } as unknown as DataTransfer;
};

/** Each event's title and the tone it is drawn in. */
const tones = (): string[][] =>
  [...document.querySelectorAll<HTMLElement>("button[data-key]")].map(
    (element) => [
      element.querySelector("span + span")?.textContent ?? "",
      /event--(primary|danger|info|ink)/.exec(element.className)?.[1] ?? "",
    ]
  );

describe("CalendarBoard", () => {
  test("should draw the week with its title and the overlapping events marked", async () => {
    renderPattern(<Plan />);
    expect(title()).toBe("7–13 Aralık 2026");
    expect(
      screen.getByRole("heading", { level: 2 }).getAttribute("aria-live")
    ).toBe("polite");
    expect(document.querySelector(".hd-calendar-board__empty")).toBeNull();
    expect(screen.getAllByRole("group", { name: /Lift 1/ })).toHaveLength(7);
    expect(tones()).toEqual([
      ["Fren bakımı", "danger"],
      ["Yağ değişimi", "danger"],
      ["Lastik", "primary"],
    ]);
    expect(
      screen.getByRole("radio", { name: "Hafta" }).getAttribute("aria-checked")
    ).toBe("true");
    expect(document.querySelector(".hd-calendar-board__pool")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should document its keys", () => {
    expect(CALENDAR_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["calendar.today", "T"],
      ["calendar.previous", "PageUp"],
      ["calendar.next", "PageDown"],
      ["calendar.day", "D"],
      ["calendar.week", "W"],
      ["calendar.month", "M"],
    ]);
  });

  test("should leave overlapping events in their own tone when told", () => {
    renderPattern(<Plan showConflicts={false} />);
    expect(tones().map(([, tone]) => tone)).toEqual([
      "primary",
      "primary",
      "primary",
    ]);
  });

  test("should change the range and the view from the keyboard", () => {
    const onDate = vi.fn();
    const onView = vi.fn();
    renderPattern(<Plan onDate={onDate} onView={onView} />);
    press("PageDown");
    expect(title()).toBe("14–20 Aralık 2026");
    // Nothing in this week.
    expect(
      document.querySelector(".hd-calendar-board__empty")?.textContent
    ).toBe("Bu aralıkta kayıt yok");
    press("PageUp");
    press("PageUp");
    expect(title()).toBe("30 Kasım – 6 Aralık 2026");
    press("t");
    expect(onDate).toHaveBeenLastCalledWith("2026-12-09");
    press("d");
    expect(onView).toHaveBeenLastCalledWith("day");
    expect(title()).toBe("9 Aralık 2026");
    press("PageDown");
    expect(title()).toBe("10 Aralık 2026");
    press("m");
    expect(title()).toBe("Aralık 2026");
    press("PageDown");
    expect(title()).toBe("Ocak 2027");
    press("PageUp");
    press("PageUp");
    expect(title()).toBe("Kasım 2026");
    press("w");
    expect(onView).toHaveBeenLastCalledWith("week");
    expect(title()).toBe("26 Ekim – 1 Kasım 2026");
  });

  test("should offer only the views it is given, their keys with them", () => {
    const onView = vi.fn();
    renderPattern(<Plan views={["month", "week"]} onView={onView} />);
    expect(
      screen.getAllByRole("radio").map((each) => each.textContent)
    ).toEqual(["Hafta", "Ay"]);
    press("d");
    expect(onView).not.toHaveBeenCalled();
    press("m");
    expect(title()).toBe("Aralık 2026");
    // Without a day view a day of the month opens its week.
    fireEvent.click(screen.getByRole("button", { name: "Perşembe 24 Aralık" }));
    expect(onView).toHaveBeenLastCalledWith("week");
    expect(title()).toBe("21–27 Aralık 2026");
    expect(calendarKeys(["week"]).map((key) => key.shortcut)).toEqual([
      "T",
      "PageUp",
      "PageDown",
      "W",
    ]);
  });

  test("should draw no picker for a single view", () => {
    const onView = vi.fn();
    const onDate = vi.fn();
    renderPattern(
      <Plan view="month" views={["month"]} onView={onView} onDate={onDate} />
    );
    expect(screen.queryAllByRole("radio")).toEqual([]);
    press("w");
    press("d");
    fireEvent.click(screen.getByRole("button", { name: "Perşembe 10 Aralık" }));
    expect(onDate).toHaveBeenLastCalledWith("2026-12-10");
    expect(onView).not.toHaveBeenCalled();
  });

  test("should leave the plain keys to a text field inside it", () => {
    const onView = vi.fn();
    renderPattern(<Plan onView={onView} />);
    const field = document.createElement("input");
    root().append(field);
    expect(fireEvent.keyDown(field, { key: "m" })).toBe(true);
    expect(onView).not.toHaveBeenCalled();
    field.remove();
  });

  test("should change the range and the view with its buttons", () => {
    renderPattern(<Plan />);
    // Today's range is on screen: "Bugün" waits and says why (qa: no button without effect).
    const todayButton = screen.getByRole("button", { name: "Bugün" });
    expect(todayButton.getAttribute("aria-disabled")).toBe("true");
    expect(todayButton.textContent).toBe("BugünBugün gösteriliyor");
    fireEvent.click(screen.getByRole("button", { name: "Sonraki" }));
    expect(title()).toBe("14–20 Aralık 2026");
    fireEvent.click(screen.getByRole("button", { name: "Önceki" }));
    fireEvent.click(screen.getByRole("button", { name: "Önceki" }));
    expect(title()).toBe("30 Kasım – 6 Aralık 2026");
    expect(todayButton.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(todayButton);
    expect(title()).toBe("7–13 Aralık 2026");
    expect(todayButton.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Ay" }));
    expect(title()).toBe("Aralık 2026");
  });

  test("should open a day of the month in the day view", async () => {
    const onView = vi.fn();
    renderPattern(<Plan view="month" onView={onView} />);
    expect(
      screen
        .getByRole("button", { name: "Çarşamba 9 Aralık" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    // The month draws no resource columns.
    expect(screen.queryByRole("group", { name: /Lift 1/ })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Perşembe 10 Aralık" }));
    expect(onView).toHaveBeenLastCalledWith("day");
    expect(title()).toBe("10 Aralık 2026");
  });

  test("should open a day of the program's own and mark today, not the day the month is held by", async () => {
    const onDay = vi.fn();
    const onDate = vi.fn();
    const onView = vi.fn();
    renderPattern(
      <Plan
        view="month"
        views={["month"]}
        today="2026-12-23"
        date="2026-12-23"
        onDayOpen={onDay}
        onDate={onDate}
        onView={onView}
      />
    );
    const marked = (): (string | null)[] =>
      within(root())
        .getAllByRole("button", { pressed: true })
        .map((day) => day.getAttribute("aria-label"));
    expect(marked()).toEqual(["Çarşamba 23 Aralık"]);
    // Another month's day on view opens its own as well; the month and the view stay.
    for (const name of ["Perşembe 10 Aralık", "Pazartesi 30 Kasım"])
      fireEvent.click(screen.getByRole("button", { name }));
    expect(onDay.mock.calls).toEqual([["2026-12-10"], ["2026-11-30"]]);
    expect(onDate).not.toHaveBeenCalled();
    expect(onView).not.toHaveBeenCalled();
    expect(title()).toBe("Aralık 2026");
    expect(await violationsInBothThemes()).toEqual([]);

    // The keys turn the month from the day in focus: a day of the new one takes it.
    const day = screen.getByRole("button", { name: "Perşembe 10 Aralık" });
    day.focus();
    fireEvent.keyDown(day, { key: "PageDown" });
    expect(title()).toBe("Ocak 2027");
    expect(onDate).toHaveBeenLastCalledWith("2027-01-01");
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Cuma 1 Ocak"
    );
    expect(within(root()).queryByRole("button", { pressed: true })).toBeNull();
    // A day both months show keeps the focus it has.
    const shared = screen.getByRole("button", { name: "Perşembe 31 Aralık" });
    shared.focus();
    fireEvent.keyDown(shared, { key: "PageUp" });
    expect(title()).toBe("Aralık 2026");
    expect(document.activeElement).toBe(shared);
    expect(marked()).toEqual(["Çarşamba 23 Aralık"]);
  });

  test("should pass the calendar's own events on", () => {
    const onEventOpen = vi.fn();
    const onSlotSelect = vi.fn();
    const onEventChange = vi.fn();
    renderPattern(
      <Plan
        view="day"
        onEventOpen={onEventOpen}
        onSlotSelect={onSlotSelect}
        onEventChange={onEventChange}
        isOff={() => false}
        bands={[{ label: "Sabah", start: "08:00", end: "12:00" }]}
        slotMinutes={30}
        renderEvent={(event) => `${event.title} · 2 kişi`}
      />
    );
    fireEvent.click(eventButton(/Fren bakımı · 2 kişi/));
    expect(onEventOpen).toHaveBeenCalledWith("e1");
    fireEvent.click(
      screen.getByRole("group", { name: "Çarşamba 9 Aralık, Lift 2" })
    );
    expect(onSlotSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        start: "2026-12-09T08:00",
        resourceId: "lift2",
      })
    );
  });

  // 4.3.1, from the engine's G9: each Ctrl+→ step was handed on, booking the job to every usta
  // it passed. The board shows a move at once and hands on the last place once it rests.
  test("should hand a walked move on once, at its last place, after it rests", () => {
    vi.useFakeTimers();
    try {
      const onEventChange = vi.fn();
      const { unmount, rerender } = renderPattern(
        <Plan view="day" onEventChange={onEventChange} isOff={() => false} />
      );
      const job = () => eventButton(/Fren bakımı/);
      const inLift = (name: RegExp) =>
        within(screen.getByRole("group", { name }))
          .queryAllByRole("button")
          .some((button) => /Fren bakımı/.test(button.textContent));
      fireEvent.keyDown(job(), { key: "ArrowRight", ctrlKey: true });
      expect(inLift(/Lift 2$/)).toBe(true);
      fireEvent.keyDown(job(), { key: "ArrowLeft", ctrlKey: true });
      fireEvent.keyDown(job(), { key: "ArrowRight", ctrlKey: true });
      expect(onEventChange).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(onEventChange).toHaveBeenCalledTimes(1);
      expect(onEventChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "e1", resourceId: "lift2" })
      );
      // The program's answer replaces what the board held.
      rerender(
        <Plan
          view="day"
          onEventChange={onEventChange}
          isOff={() => false}
          events={EVENTS.map((event) =>
            event.id === "e1" ? { ...event, resourceId: "lift2" } : event
          )}
        />
      );
      expect(inLift(/Lift 2$/)).toBe(true);
      fireEvent.keyDown(job(), { key: "ArrowLeft", ctrlKey: true });
      unmount();
      expect(onEventChange).toHaveBeenCalledTimes(2);
      expect(onEventChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "e1", resourceId: "lift1" })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  test("should place a job of the pool by dragging it onto the calendar", async () => {
    const onPoolDrop = vi.fn();
    renderPattern(
      <Plan
        view="day"
        pool={[
          { id: "j1", title: "Boya", detail: "34 AB 123" },
          { id: "j2", title: "Cam" },
        ]}
        onPoolDrop={onPoolDrop}
      />
    );
    const pool = screen.getByRole("complementary", {
      name: "Atanmamış işler",
    });
    expect(pool.textContent).toBe(
      "Atanmamış işlerBir işi takvimde boş bir yere sürükleyin.Boya34 AB 123Cam"
    );
    const job = screen.getByText("Boya").closest("li") as HTMLElement;
    expect(job.draggable).toBe(true);
    expect(await violationsInBothThemes()).toEqual([]);
    const dataTransfer = transfer();
    fireEvent.dragStart(job, { dataTransfer });
    expect(dataTransfer.getData("text/plain")).toBe("j1");
    expect(dataTransfer.effectAllowed).toBe("move");
    const slot = screen.getByRole("group", {
      name: "Çarşamba 9 Aralık, Lift 1",
    });
    fireEvent.dragOver(slot, { dataTransfer });
    fireEvent.drop(slot, { dataTransfer });
    expect(onPoolDrop).toHaveBeenCalledWith(
      "j1",
      expect.objectContaining({
        start: "2026-12-09T08:00",
        resourceId: "lift1",
      })
    );
    expect(onPoolDrop.mock.calls[0]?.[1]).not.toHaveProperty("data");
  });

  test("should open a job of the pool from the keyboard", () => {
    const onPoolOpen = vi.fn();
    renderPattern(
      <Plan
        pool={[
          { id: "j1", title: "Boya", detail: "34 AB 123" },
          { id: "j2", title: "Cam" },
        ]}
        onPoolOpen={onPoolOpen}
      />
    );
    const job = screen.getByRole("button", { name: "Boya34 AB 123" });
    expect((job.closest("li") as HTMLElement).draggable).toBe(false);
    fireEvent.click(job);
    expect(onPoolOpen).toHaveBeenCalledWith("j1");
    expect(screen.getByRole("button", { name: "Cam" }).textContent).toBe("Cam");
  });

  test("should keep its bar while the events load or fail", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderPattern(<Plan isLoading />);
    expect(title()).toBe("7–13 Aralık 2026");
    expect(screen.queryByRole("group", { name: /Lift 1/ })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Plan error="Plan okunamadı" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should say an empty range has no records", async () => {
    renderPattern(<Plan events={[]} />);
    expect(
      document.querySelector(".hd-calendar-board__empty")?.textContent
    ).toBe("Bu aralıkta kayıt yok");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

// 7.2: an event on a person and a room comes twice with one id.
describe("CalendarBoard with an event on two resources", () => {
  const PAIR: CalendarEvent[] = [
    { ...(EVENTS[0] as CalendarEvent), resourceId: "lift1" },
    { ...(EVENTS[0] as CalendarEvent), resourceId: "lift2" },
    { ...(EVENTS[1] as CalendarEvent), resourceId: "lift3" },
  ];
  const THREE = [...RESOURCES, { id: "lift3", label: "Lift 3" }];
  const column = (lift: number): HTMLElement =>
    screen.getByRole("group", { name: new RegExp(`Lift ${lift}$`) });
  const jobIn = (lift: number): HTMLElement | undefined =>
    within(column(lift))
      .queryAllByRole("button")
      .find((button) => /Fren bakımı/.test(button.textContent));
  const right = (lift: number) =>
    fireEvent.keyDown(jobIn(lift) as HTMLElement, {
      key: "ArrowRight",
      ctrlKey: true,
    });

  test("should move the copy that was moved and mark only the resource that clashes", () => {
    vi.useFakeTimers();
    try {
      const onEventChange = vi.fn();
      const plan = (events: CalendarEvent[]) => (
        <Plan
          view="day"
          events={events}
          resources={THREE}
          onEventChange={onEventChange}
        />
      );
      const { rerender } = renderPattern(plan(PAIR));
      expect(tones().map(([, tone]) => tone)).toEqual([
        "primary",
        "primary",
        "primary",
      ]);
      right(2);
      // The other copy keeps its place; only the clash on Lift 3 is marked.
      expect(jobIn(1)?.className).toMatch(/event--primary/);
      expect(jobIn(2)).toBeUndefined();
      expect(jobIn(3)?.className).toMatch(/event--danger/);
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(onEventChange.mock.calls).toEqual([
        [
          expect.objectContaining({
            id: "e1",
            resourceId: "lift3",
            fromResourceId: "lift2",
          }),
        ],
      ]);
      // The next move hands on itself alone, not the one the program already has.
      right(1);
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(onEventChange).toHaveBeenCalledTimes(2);
      expect(onEventChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          resourceId: "lift2",
          fromResourceId: "lift1",
        })
      );
      // Walked on after it was handed over: it leaves the place the program knows.
      right(2);
      // An answer to the earlier moves arrives while this one still rests.
      rerender(plan([...PAIR]));
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(onEventChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          resourceId: "lift3",
          fromResourceId: "lift2",
        })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  test("should name the first place of a walked event as the one it left", () => {
    vi.useFakeTimers();
    try {
      const onEventChange = vi.fn();
      renderPattern(
        <Plan
          view="day"
          events={[EVENTS[0] as CalendarEvent]}
          resources={THREE}
          onEventChange={onEventChange}
        />
      );
      right(1);
      right(2);
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(onEventChange.mock.calls).toEqual([
        [
          expect.objectContaining({
            resourceId: "lift3",
            fromResourceId: "lift1",
          }),
        ],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("should move an event of a plan without resources", () => {
    vi.useFakeTimers();
    try {
      const onEventChange = vi.fn();
      const event: CalendarEvent = {
        id: "e1",
        title: "Fren bakımı",
        start: "2026-12-09T09:00",
        end: "2026-12-09T10:00",
      };
      renderPattern(
        <CalendarBoard
          label="Plan"
          view="day"
          date="2026-12-09"
          today="2026-12-09"
          events={[event]}
          onViewChange={vi.fn()}
          onDateChange={vi.fn()}
          onEventChange={onEventChange}
        />
      );
      for (let step = 0; step < 2; step += 1)
        fireEvent.keyDown(eventButton(/Fren bakımı/), {
          key: "ArrowDown",
          ctrlKey: true,
        });
      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(onEventChange).toHaveBeenCalledTimes(1);
      expect(onEventChange.mock.calls[0]?.[0]).not.toHaveProperty(
        "fromResourceId",
        expect.any(String)
      );
    } finally {
      vi.useRealTimers();
    }
  });

  test("should draw a background stretch in its own tone under a booking", () => {
    renderPattern(
      <Plan
        view="day"
        events={[
          EVENTS[0] as CalendarEvent,
          {
            ...(EVENTS[1] as CalendarEvent),
            title: "Bakım",
            isBackground: true,
          },
        ]}
      />
    );
    expect(tones()).toEqual([["Fren bakımı", "primary"]]);
    expect(root().textContent).toContain("Bakım");
  });
});

describe("CalendarBoard timeline", () => {
  const FLEET = [
    { id: "v1", label: "34 ABC 123", detail: "Fiat Egea", group: "Ekonomi" },
    { id: "v2", label: "34 ABC 124", detail: "Renault Clio", group: "Ekonomi" },
    { id: "v3", label: "34 ABC 125", detail: "VW Passat", group: "Üst sınıf" },
  ];
  const RENTALS: CalendarEvent[] = [
    {
      id: "k1",
      title: "Ayşe Yılmaz",
      start: "2026-12-08T14:00",
      end: "2026-12-11T11:00",
      resourceId: "v1",
    },
    {
      id: "k2",
      title: "Mehmet Kaya",
      start: "2026-12-10T09:00",
      end: "2026-12-12T09:00",
      resourceId: "v1",
    },
    {
      id: "k3",
      title: "Periyodik bakım",
      start: "2026-12-09T00:00",
      end: "2026-12-11T00:00",
      resourceId: "v2",
      isBackground: true,
    },
  ];

  const Rentals = (props: Partial<TimelineBoardProps>): ReactElement => {
    const [view, setView] = useState<TimelineRangeView>("twoWeeks");
    const [date, setDate] = useState("2026-12-09");
    return (
      <CalendarBoard
        layout="timeline"
        label="Kiralama takvimi"
        today="2026-12-09"
        events={RENTALS}
        resources={FLEET}
        testId="plan"
        {...props}
        view={view}
        onViewChange={setView}
        date={date}
        onDateChange={setDate}
      />
    );
  };

  test("should lay the resources over two weeks and over the month's own days", async () => {
    renderPattern(<Rentals />);
    expect(title()).toBe("7–20 Aralık 2026");
    expect(root().textContent).toContain("Ekonomi");
    expect(root().textContent).toContain("Üst sınıf");
    expect(tones().map(([, tone]) => tone)).toEqual(["danger", "danger"]);
    expect(
      screen.getAllByRole("radio").map((radio) => radio.textContent)
    ).toEqual(["2 hafta", "Ay"]);
    expect(await violationsInBothThemes()).toEqual([]);
    press("PageDown");
    expect(title()).toBe("21 Aralık 2026 – 3 Ocak 2027");
    press("t");
    // There is no day view here.
    press("d");
    expect(title()).toBe("7–20 Aralık 2026");
    press("m");
    expect(title()).toBe("Aralık 2026");
    expect(root().className).toContain("hd-calendar-board--month");
    press("w");
    expect(title()).toBe("7–20 Aralık 2026");
  });

  test("should be flat inside a card", () => {
    renderPattern(
      <ContentCard>
        <Rentals />
      </ContentCard>
    );
    expect(root().classList.contains("hd-card")).toBe(false);
  });

  test("should document its keys", () => {
    expect(TIMELINE_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["calendar.today", "T"],
      ["calendar.previous", "PageUp"],
      ["calendar.next", "PageDown"],
      ["calendar.twoWeeks", "W"],
      ["calendar.month", "M"],
    ]);
  });

  test("should open a new record from its own button, greyed while read-only", () => {
    const onSelect = vi.fn();
    const newAction = { label: "Yeni kiralama", onSelect };
    const { rerender } = renderPattern(<Rentals newAction={newAction} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeni kiralama" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    rerender(
      <ReadOnlyProvider notice={{ tooltip: "Lisans geçerli değil." } as never}>
        <Rentals newAction={newAction} />
      </ReadOnlyProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: /Yeni kiralama/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  // The engines' volume rows (S12, S16): a month of 300 vehicles within 300 ms, board included.
  test("should draw 300 resources and 1,800 events over a month within 300 ms", () => {
    const resources = Array.from({ length: 300 }, (_, index) => ({
      id: `v${index}`,
      label: `34 ABC ${index}`,
      group: `Sınıf ${index % 6}`,
    }));
    const day = (value: number): string => String(value).padStart(2, "0");
    const events = Array.from({ length: 1800 }, (_, index) => ({
      id: `k${index}`,
      title: `Müşteri ${index}`,
      start: `2026-12-${day(1 + (index % 6) * 5)}T10:00`,
      end: `2026-12-${day(4 + (index % 6) * 5)}T10:00`,
      resourceId: `v${Math.floor(index / 6)}`,
    }));
    const board = (
      <CalendarBoard
        layout="timeline"
        label="Kiralama takvimi"
        view="month"
        date="2026-12-09"
        today="2026-12-09"
        events={events}
        resources={resources}
        onViewChange={vi.fn()}
        onDateChange={vi.fn()}
        onEventChange={vi.fn()}
      />
    );
    renderPattern(board).unmount();
    const times = Array.from({ length: 3 }, () => {
      const start = cpuMs();
      const { unmount } = renderPattern(board);
      const took = cpuMs() - start;
      unmount();
      return took;
    });
    expect(Math.min(...times)).toBeLessThan(300);
  });
});
