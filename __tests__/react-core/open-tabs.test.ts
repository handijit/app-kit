import { describe, expect, test } from "vitest";

import {
  applyTabMove,
  lostTabs,
  openTabs,
  redrawTab,
  resetTab,
  restTabs,
  shownTab,
  tabIdentity,
} from "../../lib/react/navigation/open-tabs";
import type { OpenTabs, TabMove } from "../../lib/react/navigation/open-tabs";

type Route = { view: string; id?: string | null; section?: string; q?: string };
type State = OpenTabs<Route>;

const rules = { identity: tabIdentity, maxDepth: 50 };
const run = (state: State, ...moves: TabMove<Route>[]): State =>
  moves.reduce((now, move) => applyTabMove(now, move, rules), state);
const go = (route: Route, from?: number): TabMove<Route> => ({
  kind: "navigate",
  route,
  ...(from === undefined ? {} : { from }),
});
const put = (route: Route, from?: number): TabMove<Route> => ({
  kind: "replace",
  route,
  ...(from === undefined ? {} : { from }),
});
const BACK = { kind: "back" } as const;
const show = (tab: number): TabMove<Route> => ({ kind: "show", tab });
const close = (tab: number): TabMove<Route> => ({ kind: "close", tab });
const start = openTabs<Route>({ view: "today" });
const names = ({ tabs }: State): string[] =>
  tabs.map(({ route }) => tabIdentity(route));

describe("tabIdentity", () => {
  test("a view is one tab, and each of its records one of its own", () => {
    expect(tabIdentity({ view: "orders" })).toBe("orders");
    expect(tabIdentity({ view: "order", id: "7" } as Route)).toBe("order:7");
    expect(tabIdentity({ view: "order", id: null } as Route)).toBe("order:");
  });
});

describe("opening", () => {
  test("a screen opens beside the others and comes on view", () => {
    const state = run(
      start,
      go({ view: "orders" }),
      go({ view: "order", id: "1" })
    );
    expect(names(state)).toEqual(["today", "orders", "order:1"]);
    expect(shownTab(state).route).toEqual({ view: "order", id: "1" });
  });

  test("an open one is shown as it was left, wherever it is asked from", () => {
    const left = run(
      start,
      go({ view: "orders" }),
      put({ view: "orders", section: "closed" }, 1),
      go({ view: "today" })
    );
    const state = run(left, go({ view: "orders" }));
    expect(names(state)).toEqual(["today", "orders"]);
    expect(shownTab(state)).toMatchObject({
      round: 0,
      route: { view: "orders", section: "closed" },
    });
    // The place it already stands at is no step.
    expect(run(state, go({ view: "orders" })).trail).toBe(state.trail);
  });

  test("asked for something else it is drawn anew on it, without what was chosen in it", () => {
    const open = run(start, go({ view: "orders", q: "a" }), show(0));
    open.tabs[1]?.kept.set("search", "kahve");
    const state = run(open, go({ view: "orders", q: "b" }));
    expect(shownTab(state)).toMatchObject({
      id: 1,
      round: 1,
      route: { view: "orders", q: "b" },
    });
    expect(shownTab(state).kept.size).toBe(0);
    expect(lostTabs(open, state)).toEqual([1]);
  });

  test("asked by its own screen it goes on there", () => {
    const state = run(
      start,
      go({ view: "orders" }),
      go({ view: "orders", q: "b" }, 1)
    );
    expect(shownTab(state)).toMatchObject({ id: 1, round: 0 });
    expect(shownTab(run(state, BACK)).route).toEqual({ view: "orders" });
  });
});

describe("a saved or deleted record", () => {
  test("a new one becomes that record, wherever Back finds it", () => {
    const state = run(
      start,
      go({ view: "order", id: null }),
      go({ view: "today" }),
      go({ view: "order", id: null }),
      put({ view: "order", id: "9" }, 1)
    );
    expect(names(state)).toEqual(["today", "order:9"]);
    expect(shownTab(run(state, BACK, BACK)).route.id).toBe("9");
  });

  test("one saved behind another tab changes its own and takes nobody with it", () => {
    const state = run(
      start,
      go({ view: "order", id: null }),
      show(0),
      go({ view: "order", id: "9" }, 1)
    );
    expect(shownTab(state).route).toEqual({ view: "today" });
    expect(names(state)).toEqual(["today", "order:9"]);
  });

  test("a deleted one goes back to its list, which stays one tab as it was left", () => {
    const open = run(
      start,
      go({ view: "orders", section: "closed" }),
      go({ view: "order", id: "1" })
    );
    const state = run(open, put({ view: "orders" }, 2));
    expect(names(state)).toEqual(["today", "orders"]);
    expect(shownTab(state)).toMatchObject({ id: 1, round: 0 });
    expect(shownTab(run(state, BACK)).id).toBe(0);
    // Deleted behind another tab: that one stays on view, and the list opens on what was asked.
    const behind = run(open, show(0), put({ view: "orders", q: "x" }, 2));
    expect(shownTab(behind).id).toBe(0);
    expect(behind.tabs[1]).toMatchObject({ round: 1, route: { q: "x" } });
  });

  test("a tab that is closed goes nowhere", () => {
    expect(run(start, put({ view: "orders" }, 5))).toBe(start);
    expect(run(start, show(5))).toBe(start);
    expect(run(start, close(5))).toBe(start);
  });

  test("the shell's replace is of the tab on view", () => {
    expect(names(run(start, put({ view: "orders" })))).toEqual(["orders"]);
  });
});

describe("Back", () => {
  test("Teslim edilen → Borç → Back is Teslim edilen", () => {
    const state = run(
      start,
      go({ view: "orders" }),
      put({ view: "orders", section: "delivered" }, 1),
      go({ view: "debts" }, 1),
      BACK
    );
    expect(shownTab(state).route).toEqual({
      view: "orders",
      section: "delivered",
    });
  });

  test("goes the way that was looked at, not the order of the tabs", () => {
    const state = run(
      start,
      go({ view: "orders" }),
      go({ view: "debts" }),
      show(0),
      BACK
    );
    expect(shownTab(state).route.view).toBe("debts");
    expect(shownTab(run(state, BACK, BACK, BACK, BACK)).route.view).toBe(
      "today"
    );
  });

  test("skips a closed tab", () => {
    const state = run(
      start,
      go({ view: "orders" }),
      go({ view: "debts" }),
      close(1),
      BACK
    );
    expect(shownTab(state).route.view).toBe("today");
    expect(state.trail).toHaveLength(1);
  });

  test("to what the tab was drawn anew over draws that again", () => {
    const state = run(
      start,
      go({ view: "orders", q: "a" }),
      show(0),
      go({ view: "orders", q: "b" }),
      BACK,
      BACK
    );
    expect(shownTab(state)).toMatchObject({ round: 2, route: { q: "a" } });
  });

  test("keeps no more steps than it is told", () => {
    const two = { ...rules, maxDepth: 2 };
    const state = [go({ view: "a" }), go({ view: "b" })].reduce(
      (now, move) => applyTabMove(now, move, two),
      start
    );
    expect(state.trail).toHaveLength(2);
    expect(state.tabs).toHaveLength(3);
  });
});

describe("closing", () => {
  const three = run(start, go({ view: "orders" }), go({ view: "debts" }));

  test("shows the one looked at before, else a neighbour; the only one stays", () => {
    expect(shownTab(run(three, show(0), close(0))).route.view).toBe("debts");
    expect(shownTab(run(three, close(0))).route.view).toBe("debts");
    const forgotten = { ...three, trail: three.trail.slice(-1) };
    expect(shownTab(run(forgotten, close(2))).route.view).toBe("orders");
    expect(
      shownTab(run({ ...three, trail: three.trail.slice(0, 1) }, close(0)))
        .route.view
    ).toBe("orders");
    expect(run(start, close(0))).toBe(start);
  });
});

describe("resting and redrawing", () => {
  test("over the limit the one looked at longest ago rests, one that is held never", () => {
    const three = run(start, go({ view: "orders" }), go({ view: "debts" }));
    expect(restTabs(three, 3, () => false)).toBe(three);
    const resting = (state: State): boolean[] =>
      state.tabs.map(({ isResting }) => isResting);
    const rested = restTabs(three, 2, () => false);
    expect(resting(rested)).toEqual([true, false, false]);
    expect(resting(restTabs(three, 2, (id) => id === 0))).toEqual([
      false,
      false,
      false,
    ]);
    // On view again it is drawn, from where it stood.
    expect(resting(run(rested, show(0)))).toEqual([false, false, false]);
  });

  test("a tab drawn anew where it stands keeps its steps", () => {
    const state = redrawTab(run(start, go({ view: "orders" })), 1);
    expect(shownTab(state).round).toBe(1);
    expect(state.trail.at(-1)?.round).toBe(1);
    expect(redrawTab(state, 9)).toBe(state);
  });
});

describe("a tab put back to what a route says", () => {
  const left = run(
    start,
    go({ view: "orders" }),
    put({ view: "orders", section: "closed" }, 1),
    show(0)
  );
  const reset = (state: State, route: Route, held: readonly number[] = []) =>
    resetTab(state, route, rules, (id) => held.includes(id));

  test("goes back to its first section, drawn anew, and nobody moves", () => {
    const state = reset(left, { view: "orders" });
    expect(state.tabs[1]).toMatchObject({
      route: { view: "orders" },
      round: 1,
    });
    expect(shownTab(state).id).toBe(0);
  });

  test("stays when it stands there, when something is typed in it, when it is not open", () => {
    const there = run(start, go({ view: "orders" }));
    expect(reset(there, { view: "orders" })).toBe(there);
    expect(reset(left, { view: "orders" }, [1])).toBe(left);
    expect(reset(left, { view: "stock" })).toBe(left);
  });

  test("is left to the move itself when the route names another section", () => {
    expect(reset(left, { view: "orders", section: "open" })).toBe(left);
  });
});
