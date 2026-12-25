import { act, render, renderHook, screen } from "@testing-library/react";
import { StrictMode } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import type { LeaveGuard, Navigation } from "../../lib/react";
import {
  createNavigation,
  hasUnsavedWork,
  installEarlyInput,
  NavigationProvider,
  uninstallEarlyInput,
  useLeaveGuard,
  useNavigation,
  useOptionalNavigation,
} from "../../lib/react";

type Route = { view: string; id?: number };

type Seen = { current: Navigation<Route> };

/** Hands the navigation of its provider out, as every render sees it. */
const Spy = ({ seen }: { seen: Seen }) => {
  seen.current = useNavigation<Route>();
  return null;
};

const seenOf = (): Seen => ({ current: null as unknown as Navigation<Route> });

/** A screen with a leave guard, which writes whether it is asking. */
const Guarded = ({
  name,
  isDirty,
  guards,
}: {
  name: string;
  isDirty: boolean;
  guards: Record<string, LeaveGuard>;
}) => {
  const guard = useLeaveGuard(isDirty);
  guards[name] = guard;
  return <p data-testid={name}>{guard.isAsking ? "asking" : "quiet"}</p>;
};

const mount = (children?: ReactNode, initial: Route = { view: "home" }) => {
  const seen = seenOf();
  const view = render(
    <NavigationProvider initial={initial}>
      <Spy seen={seen} />
      {children}
    </NavigationProvider>
  );
  return { seen, ...view };
};

describe("NavigationProvider", () => {
  test("should open routes over each other and go back the way it came", () => {
    const { seen } = mount();
    expect(seen.current.route).toEqual({ view: "home" });
    expect(seen.current.canGoBack).toBe(false);
    expect(seen.current.pending).toBeNull();
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    act(() => {
      seen.current.navigate({ view: "detail", id: 1 });
    });
    expect(seen.current.route).toEqual({ view: "detail", id: 1 });
    expect(seen.current.canGoBack).toBe(true);
    act(() => {
      seen.current.back();
    });
    expect(seen.current.route).toEqual({ view: "list" });
    act(() => {
      seen.current.back();
    });
    act(() => {
      seen.current.back();
    });
    expect(seen.current.route).toEqual({ view: "home" });
    expect(seen.current.canGoBack).toBe(false);
  });

  test("should add no step for the route already on top", () => {
    const { seen } = mount();
    act(() => {
      seen.current.navigate({ view: "home" });
    });
    expect(seen.current.canGoBack).toBe(false);
  });

  test("should put a route in place of the current one", () => {
    const { seen } = mount();
    act(() => {
      seen.current.navigate({ view: "detail" });
    });
    act(() => {
      seen.current.replace({ view: "detail", id: 7 });
    });
    expect(seen.current.route).toEqual({ view: "detail", id: 7 });
    act(() => {
      seen.current.back();
    });
    expect(seen.current.route).toEqual({ view: "home" });
  });

  test("should keep at most maxDepth routes, reading the latest value", () => {
    const seen = seenOf();
    const tree = (maxDepth?: number) => (
      <NavigationProvider<Route> initial={{ view: "a" }} maxDepth={maxDepth}>
        <Spy seen={seen} />
      </NavigationProvider>
    );
    const { rerender } = render(tree());
    rerender(tree(2));
    for (const view of ["b", "c", "d"])
      act(() => {
        seen.current.navigate({ view });
      });
    act(() => {
      seen.current.back();
    });
    expect(seen.current.route).toEqual({ view: "c" });
    expect(seen.current.canGoBack).toBe(false);
  });

  test("should tell routes apart with isSame", () => {
    const seen = seenOf();
    render(
      <NavigationProvider<Route>
        initial={{ view: "list", id: 1 }}
        isSame={(a, b) => a.view === b.view}
      >
        <Spy seen={seen} />
      </NavigationProvider>
    );
    act(() => {
      seen.current.navigate({ view: "list", id: 2 });
    });
    expect(seen.current.route).toEqual({ view: "list", id: 1 });
    expect(seen.current.canGoBack).toBe(false);
  });

  test("should do nothing on proceed or stay without a stopped move", () => {
    const { seen } = mount();
    act(() => {
      seen.current.proceed();
      seen.current.stay();
    });
    expect(seen.current.route).toEqual({ view: "home" });
    expect(seen.current.pending).toBeNull();
  });

  test("should stop moves while a blocker says so", () => {
    const { seen } = mount();
    let isBlocking = true;
    let remove: () => void = () => undefined;
    act(() => {
      remove = seen.current.addBlocker(() => isBlocking);
    });
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    expect(seen.current.route).toEqual({ view: "home" });
    expect(seen.current.pending).toEqual({
      kind: "navigate",
      route: { view: "list" },
    });
    act(() => {
      seen.current.proceed();
    });
    expect(seen.current.route).toEqual({ view: "list" });
    expect(seen.current.pending).toBeNull();
    isBlocking = false;
    act(() => {
      seen.current.navigate({ view: "detail" });
    });
    expect(seen.current.route).toEqual({ view: "detail" });
    act(() => {
      remove();
    });
  });
});

describe("useNavigation", () => {
  test("should throw outside a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderHook(() => useNavigation())).toThrow(
      "useNavigation: no NavigationProvider above this component; wrap the program in one"
    );
  });
});

describe("useOptionalNavigation", () => {
  test("should be null outside a provider", () => {
    const { result } = renderHook(() => useOptionalNavigation());
    expect(result.current).toBeNull();
  });

  test("should be the provider's navigation inside one", () => {
    const { result } = renderHook(() => useOptionalNavigation<Route>(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <NavigationProvider initial={{ view: "home" }}>
          {children}
        </NavigationProvider>
      ),
    });
    expect(result.current?.route).toEqual({ view: "home" });
  });
});

describe("useLeaveGuard", () => {
  const guards: Record<string, LeaveGuard> = {};
  const tree = (seen: Seen, dirty: { a: boolean; b?: boolean }) => (
    <NavigationProvider initial={{ view: "home" }}>
      <Spy seen={seen} />
      <Guarded name="a" isDirty={dirty.a} guards={guards} />
      {dirty.b !== undefined && (
        <Guarded name="b" isDirty={dirty.b} guards={guards} />
      )}
    </NavigationProvider>
  );

  test("should let every move through while clean", () => {
    const seen = seenOf();
    render(tree(seen, { a: false }));
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    expect(seen.current.route).toEqual({ view: "list" });
    expect(screen.getByTestId("a").textContent).toBe("quiet");
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should stop a move while dirty and stay on the answer to stay", () => {
    const seen = seenOf();
    render(tree(seen, { a: true }));
    expect(hasUnsavedWork()).toBe(true);
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    expect(seen.current.route).toEqual({ view: "home" });
    expect(screen.getByTestId("a").textContent).toBe("asking");
    act(() => {
      guards.a?.stay();
    });
    expect(screen.getByTestId("a").textContent).toBe("quiet");
    expect(seen.current.route).toEqual({ view: "home" });
    expect(seen.current.pending).toBeNull();
  });

  test("should not take the screen that is open for a move", () => {
    const seen = seenOf();
    render(tree(seen, { a: true }));
    act(() => {
      seen.current.navigate({ view: "home" });
    });
    expect(screen.getByTestId("a").textContent).toBe("quiet");
    expect(seen.current.pending).toBeNull();
    // The same screen of a record is another place.
    act(() => {
      seen.current.navigate({ view: "home", id: 1 });
    });
    expect(screen.getByTestId("a").textContent).toBe("asking");
  });

  test("should carry the stopped move out on the answer to leave", () => {
    const seen = seenOf();
    const { rerender } = render(tree(seen, { a: false }));
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    rerender(tree(seen, { a: true }));
    act(() => {
      seen.current.back();
    });
    expect(screen.getByTestId("a").textContent).toBe("asking");
    act(() => {
      guards.a?.proceed();
    });
    expect(seen.current.route).toEqual({ view: "home" });
    expect(screen.getByTestId("a").textContent).toBe("quiet");
  });

  test("should let the next move through once released, until clean again", () => {
    const seen = seenOf();
    const { rerender } = render(tree(seen, { a: true }));
    act(() => {
      guards.a?.release();
    });
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    expect(seen.current.route).toEqual({ view: "list" });
    // Saved, then changed again: the guard asks once more.
    rerender(tree(seen, { a: false }));
    rerender(tree(seen, { a: true }));
    act(() => {
      seen.current.navigate({ view: "detail" });
    });
    expect(seen.current.route).toEqual({ view: "list" });
    expect(screen.getByTestId("a").textContent).toBe("asking");
  });

  test("should ask only through the first dirty guard", () => {
    const seen = seenOf();
    render(tree(seen, { a: false, b: true }));
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    expect(screen.getByTestId("a").textContent).toBe("quiet");
    expect(screen.getByTestId("b").textContent).toBe("asking");
  });

  test("should keep the question when another guard goes away", () => {
    const seen = seenOf();
    const { rerender } = render(tree(seen, { a: true, b: false }));
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    rerender(tree(seen, { a: true }));
    expect(screen.getByTestId("a").textContent).toBe("asking");
    expect(seen.current.pending).toEqual({
      kind: "navigate",
      route: { view: "list" },
    });
  });

  test("should drop the question when its screen goes away", () => {
    const seen = seenOf();
    const { rerender } = render(tree(seen, { a: false, b: true }));
    act(() => {
      seen.current.navigate({ view: "list" });
    });
    expect(seen.current.pending).not.toBeNull();
    rerender(tree(seen, { a: false }));
    expect(seen.current.pending).toBeNull();
    expect(seen.current.route).toEqual({ view: "home" });
  });

  test("should apply a stopped Back once under StrictMode", () => {
    const seen = seenOf();
    render(
      <StrictMode>
        <NavigationProvider initial={{ view: "a" }}>
          <Spy seen={seen} />
        </NavigationProvider>
      </StrictMode>
    );
    act(() => {
      seen.current.navigate({ view: "b" });
    });
    act(() => {
      seen.current.navigate({ view: "c" });
    });
    act(() => {
      seen.current.addBlocker(() => true);
    });
    act(() => {
      seen.current.back();
    });
    act(() => {
      seen.current.proceed();
    });
    expect(seen.current.route).toEqual({ view: "b" });
  });
});

describe("createNavigation", () => {
  afterEach(() => {
    uninstallEarlyInput();
  });

  test("should share one context with the kit's own provider and hooks", () => {
    const typed = createNavigation<Route>();
    const seen = seenOf();
    let typedSeen: Navigation<Route> | null = null;
    const TypedSpy = () => {
      typedSeen = typed.useNavigation();
      return null;
    };
    render(
      <typed.NavigationProvider initial={{ view: "home" }}>
        <Spy seen={seen} />
        <TypedSpy />
      </typed.NavigationProvider>
    );
    expect(typed.useLeaveGuard).toBe(useLeaveGuard);
    act(() => {
      (typedSeen as unknown as Navigation<Route>).navigate({ view: "list" });
    });
    expect(seen.current.route).toEqual({ view: "list" });
    act(() => {
      (typedSeen as unknown as Navigation<Route>).replace({ view: "card" });
    });
    expect(seen.current.route).toEqual({ view: "card" });
    expect(seen.current.canGoBack).toBe(true);
  });

  test("should arm the early keys on a move to a screen that takes typing", () => {
    const holder = installEarlyInput();
    const typed = createNavigation<Route>({
      takesEarlyInput: (route) => route.view === "new",
    });
    const { result } = renderHook(() => typed.useNavigation(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <typed.NavigationProvider initial={{ view: "home" }}>
          {children}
        </typed.NavigationProvider>
      ),
    });
    const first = result.current.navigate;
    act(() => {
      result.current.navigate({ view: "list" });
    });
    expect(holder.isActive).toBe(false);
    act(() => {
      result.current.navigate({ view: "new" });
    });
    expect(holder.isActive).toBe(true);
    expect(result.current.route).toEqual({ view: "new" });
    holder.release();
    expect(holder.isActive).toBe(false);
    act(() => {
      result.current.replace({ view: "card" });
    });
    expect(holder.isActive).toBe(false);
    act(() => {
      result.current.replace({ view: "new" });
    });
    expect(holder.isActive).toBe(true);
    // As stable as the kit's moves: a screen's effects do not run again.
    expect(result.current.navigate).toBe(first);
  });

  test("should arm or release for the route on view", () => {
    const holder = installEarlyInput();
    const identity = vi.fn((route: Route) => `${route.view}:${route.id}`);
    const typed = createNavigation<Route>({
      takesEarlyInput: (route) => route.view === "new",
      identity,
    });
    const { rerender } = renderHook(
      ({ route }: { route: Route }) => typed.useRouteEarlyInput(route),
      { initialProps: { route: { view: "new", id: 1 } as Route } }
    );
    expect(holder.isActive).toBe(true);
    expect(identity).toHaveBeenLastCalledWith({ view: "new", id: 1 });
    rerender({ route: { view: "list" } });
    expect(holder.isActive).toBe(false);
  });

  test("should take no early keys and use the view by default", () => {
    const holder = installEarlyInput();
    const typed = createNavigation<Route>();
    renderHook(() => typed.useRouteEarlyInput({ view: "new" }));
    expect(holder.isActive).toBe(false);
    const { result } = renderHook(() => typed.useNavigation(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <typed.NavigationProvider initial={{ view: "home" }}>
          {children}
        </typed.NavigationProvider>
      ),
    });
    act(() => {
      result.current.navigate({ view: "new" });
    });
    act(() => {
      result.current.replace({ view: "new", id: 2 });
    });
    expect(holder.isActive).toBe(false);
  });
});
