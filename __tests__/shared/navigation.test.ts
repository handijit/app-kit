import { describe, expect, test, vi } from "vitest";

import {
  applyMove,
  createRouteIdentity,
  currentNavItem,
  navCommands,
  navItemsOf,
  navShortcutOf,
  sameRoute,
  visibleNavGroups,
  withoutWriteCommands,
} from "@handijitcom/app-kit";
import type { NavGroupBase, NavItemBase } from "@handijitcom/app-kit";

type Route = { view: string; id?: string | number | null; kind?: string };
type Item = NavItemBase<Route>;

const item = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  label: id.toUpperCase(),
  route: { view: id },
  ...extra,
});

const GROUPS: NavGroupBase<Item>[] = [
  {
    id: "main",
    label: "Ana",
    items: [
      item("home"),
      item("orders", { matches: ["order", "order-lines"] }),
      item("secret", { isHidden: true }),
    ],
  },
  { id: "hidden", items: [item("admin", { isHidden: true })] },
  { id: "more", items: [item("stock", { isHidden: false })] },
];

describe("visibleNavGroups and navItemsOf", () => {
  test("should leave out hidden sections and the groups they empty", () => {
    expect(
      visibleNavGroups<Route, Item>(GROUPS).map((group) => ({
        id: group.id,
        items: group.items.map((entry) => entry.id),
      }))
    ).toEqual([
      { id: "main", items: ["home", "orders"] },
      { id: "more", items: ["stock"] },
    ]);
    expect(navItemsOf<Route, Item>(GROUPS).map((entry) => entry.id)).toEqual([
      "home",
      "orders",
      "stock",
    ]);
    expect(visibleNavGroups([])).toEqual([]);
  });
});

describe("currentNavItem", () => {
  test("should find the section of a route by its view or its matches", () => {
    expect(currentNavItem<Route, Item>(GROUPS, { view: "home" })?.id).toBe(
      "home"
    );
    expect(
      currentNavItem<Route, Item>(GROUPS, { view: "order", id: "7" })?.id
    ).toBe("orders");
    expect(currentNavItem<Route, Item>(GROUPS, { view: "nowhere" })).toBe(
      undefined
    );
    expect(currentNavItem<Route, Item>(GROUPS, { view: "secret" })).toBe(
      undefined
    );
  });
});

describe("navShortcutOf", () => {
  const many: NavGroupBase<Item>[] = [
    {
      id: "g",
      items: Array.from({ length: 10 }, (_, index) =>
        item(`s${String(index)}`)
      ),
    },
  ];

  test("should number the first nine visible sections", () => {
    expect(navShortcutOf(GROUPS, "home")).toBe("⌘1");
    expect(navShortcutOf(GROUPS, "stock")).toBe("⌘3");
    expect(navShortcutOf(GROUPS, "orders", "Ctrl+")).toBe("Ctrl+2");
    expect(navShortcutOf(many, "s8")).toBe("⌘9");
  });

  test("should answer undefined for a hidden, unknown or tenth section", () => {
    expect(navShortcutOf(GROUPS, "secret")).toBe(undefined);
    expect(navShortcutOf(GROUPS, "nope")).toBe(undefined);
    expect(navShortcutOf(many, "s9")).toBe(undefined);
  });
});

describe("navCommands", () => {
  test("should make a command per visible section, shortcuts on the first nine", () => {
    const navigate = vi.fn();
    const many: NavGroupBase<Item>[] = [
      {
        id: "g",
        items: Array.from({ length: 10 }, (_, index) =>
          item(`s${String(index)}`)
        ),
      },
    ];
    const commands = navCommands(many, { group: "Git", navigate });
    expect(commands.length).toBe(10);
    expect(commands[0]).toEqual({
      id: "nav-s0",
      label: "S0",
      group: "Git",
      shortcut: "⌘1",
      onSelect: expect.any(Function) as unknown,
    });
    expect("shortcut" in (commands[9] as object)).toBe(false);
    commands[3]?.onSelect();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith({ view: "s3" });
  });

  test("should write another modifier", () => {
    const commands = navCommands(GROUPS, {
      group: "Go",
      navigate: () => undefined,
      modifier: "Ctrl+",
    });
    expect(commands.map((command) => command.shortcut)).toEqual([
      "Ctrl+1",
      "Ctrl+2",
      "Ctrl+3",
    ]);
  });
});

describe("withoutWriteCommands", () => {
  const commands = [{ id: "a" }, { id: "write" }, { id: "b" }];

  test("should keep every command when the program may write", () => {
    const kept = withoutWriteCommands(commands, ["write"], false);
    expect(kept).toEqual(commands);
    expect(kept).not.toBe(commands);
  });

  test("should leave out the write commands while read-only", () => {
    expect(
      withoutWriteCommands(commands, new Set(["write", "x"]), true)
    ).toEqual([{ id: "a" }, { id: "b" }]);
  });
});

describe("sameRoute", () => {
  test("should compare primitives by Object.is", () => {
    expect(sameRoute(1, 1)).toBe(true);
    expect(sameRoute(Number.NaN, Number.NaN)).toBe(true);
    expect(sameRoute(0, -0)).toBe(false);
    expect(sameRoute("a", "b")).toBe(false);
    expect(sameRoute(null, undefined)).toBe(false);
  });

  test("should compare arrays item by item", () => {
    expect(sameRoute([1, [2]], [1, [2]])).toBe(true);
    expect(sameRoute([1, 2], [1])).toBe(false);
    expect(sameRoute([1, 2], [1, 3])).toBe(false);
    expect(sameRoute([], {})).toBe(false);
  });

  test("should compare plain objects whatever the key order", () => {
    expect(sameRoute({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 })).toBe(true);
    expect(sameRoute({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameRoute({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameRoute({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameRoute({ a: 1 }, { b: 1 })).toBe(false);
  });

  test("should not treat other objects as plain", () => {
    expect(sameRoute(new Date(0), new Date(0))).toBe(false);
    const date = new Date(0);
    expect(sameRoute(date, date)).toBe(true);
    expect(sameRoute({ a: 1 }, Object.create({ a: 1 }) as object)).toBe(false);
  });

  test("should not read an inherited key as an own one", () => {
    const inherited = Object.create({ a: undefined }) as Record<
      string,
      unknown
    >;
    inherited.b = 1;
    expect(sameRoute({ a: 2 }, { b: 1 })).toBe(false);
  });
});

describe("applyMove", () => {
  const a = { view: "a" };
  const b = { view: "b" };
  const c = { view: "c" };

  test("should push a new route and skip the one already on top", () => {
    expect(applyMove([a], { kind: "navigate", route: b })).toEqual([a, b]);
    const stack = [a, b];
    expect(applyMove(stack, { kind: "navigate", route: { view: "b" } })).toBe(
      stack
    );
    expect(applyMove([], { kind: "navigate", route: a })).toEqual([a]);
  });

  test("should replace the top route", () => {
    expect(applyMove([a, b], { kind: "replace", route: c })).toEqual([a, c]);
    expect(applyMove([], { kind: "replace", route: c })).toEqual([c]);
  });

  test("should go back, but stay on the first route", () => {
    expect(applyMove([a, b], { kind: "back" })).toEqual([a]);
    const first = [a];
    expect(applyMove(first, { kind: "back" })).toBe(first);
    const empty: { view: string }[] = [];
    expect(applyMove(empty, { kind: "back" })).toBe(empty);
  });

  test("should keep at most maxDepth routes, the oldest going first", () => {
    expect(
      applyMove([a, b], { kind: "navigate", route: c }, { maxDepth: 2 })
    ).toEqual([b, c]);
    expect(
      applyMove([a, b], { kind: "navigate", route: c }, { maxDepth: 2.9 })
    ).toEqual([b, c]);
  });

  test("should fall back to 50 for an out-of-range depth", () => {
    const stack = Array.from({ length: 50 }, (_, index) => ({
      view: `v${String(index)}`,
    }));
    for (const maxDepth of [0, -1, Number.NaN]) {
      const next = applyMove(
        stack,
        { kind: "navigate", route: c },
        { maxDepth }
      );
      expect(next.length).toBe(50);
      expect(next[0]).toEqual({ view: "v1" });
    }
    expect(
      applyMove(
        stack,
        { kind: "navigate", route: c },
        {
          maxDepth: Number.POSITIVE_INFINITY,
        }
      ).length
    ).toBe(51);
  });

  test("should take another sameness", () => {
    const isSame = (x: { view: string }, y: { view: string }): boolean =>
      x.view[0] === y.view[0];
    const stack = [{ view: "list" }];
    expect(
      applyMove(
        stack,
        { kind: "navigate", route: { view: "ledger" } },
        { isSame }
      )
    ).toBe(stack);
  });
});

describe("createRouteIdentity", () => {
  test("should key a plain view by its name", () => {
    const identity = createRouteIdentity<Route>({ recordViews: ["order"] });
    expect(identity({ view: "orders", id: "7" })).toBe("orders");
  });

  test("should key a record view by its record, a new one as new", () => {
    const identity = createRouteIdentity<Route>({ recordViews: ["order"] });
    expect(identity({ view: "order", id: "7" })).toBe("order:7");
    expect(identity({ view: "order", id: 0 })).toBe("order:0");
    expect(identity({ view: "order", id: null })).toBe("order:new");
    expect(identity({ view: "order" })).toBe("order:new");
  });

  test("should add what else makes a record screen another one", () => {
    const identity = createRouteIdentity<Route>({
      recordViews: ["document"],
      qualify: (route) => route.kind ?? "",
    });
    expect(identity({ view: "document", kind: "invoice" })).toBe(
      "document:new:invoice"
    );
    expect(identity({ view: "document", id: "3" })).toBe("document:3");
  });
});
