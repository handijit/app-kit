import type { NavigationMove, RouteLike } from "@handijitcom/app-kit";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactElement, ReactNode } from "react";
import { flushSync } from "react-dom";

import { releaseEarlyInput } from "../early-input/early-input-store";
import {
  afterSaves,
  askBeforeLosingTab,
  hasUnsavedWorkIn,
} from "../unsaved-work/unsaved-work";
import { NavigationContext } from "./navigation-context";
import type { InternalNavigation } from "./navigation-context";
import { OpenTabContext, useOpenTab } from "./open-tab-context";
import type { OpenTabScope } from "./open-tab-context";
import {
  applyTabMove,
  lostTabs,
  openTabs,
  redrawTab,
  resetTab,
  restTabs,
  shownTab,
  TAB_LIMIT,
  tabIdentity,
} from "./open-tabs";
import type { OpenTab, OpenTabs, TabMove, TabRules } from "./open-tabs";

type TabsOptions<Route extends RouteLike> = {
  /** What makes two routes one tab (default: the view, and the record of a route with an `id`). */
  identity?: (route: Route) => string;
  /**
   * The screens that are a form from the start (a new receipt): saved, one makes room for what its save opens
   * instead of staying open, filled in, beside it.
   */
  isForm?: ((route: Route) => boolean) | undefined;
  /** The most screens kept as they are (default 20); one something is typed in is always kept. */
  limit?: number;
};

/** A tab's names: what its screen said itself, and its page's title. */
type TabNames = { readonly own?: string; readonly page?: string };

/** The open tabs as the shell draws them. */
type OpenTabsView<Route extends RouteLike> = {
  /** In the order they were opened. */
  readonly tabs: readonly OpenTab<Route>[];
  /** The id of the tab on view. */
  readonly shown: number;
  /** What a tab's screen calls itself; undefined until it has said. */
  readonly titleOf: (id: number) => string | undefined;
  readonly show: (id: number) => void;
  /** Closes a tab, after asking about what is typed in it; the only one stays. */
  readonly close: (id: number) => void;
};

/** What the scope of one tab is made of. */
type Moves = Pick<
  InternalNavigation,
  | "addBlocker"
  | "back"
  | "canGoBack"
  | "pending"
  | "pendingBlocker"
  | "proceed"
  | "proceedAfter"
  | "reset"
  | "setRefusal"
  | "stay"
> & {
  readonly navigate: (route: RouteLike, from?: number) => void;
  readonly replace: (route: RouteLike, from?: number) => void;
  readonly show: (id: number) => void;
  readonly name: (id: number, title: string, isOwn: boolean) => void;
};

const OpenTabsContext = createContext<OpenTabsView<RouteLike> | null>(null);
const MovesContext = createContext<Moves | null>(null);

/** The open tabs; null in a program without them. */
const useOpenTabs = <
  Route extends RouteLike = RouteLike,
>(): OpenTabsView<Route> | null =>
  useContext(OpenTabsContext) as unknown as OpenTabsView<Route> | null;

/** Closes the tab a screen stands in; undefined without tabs, and in the only one. */
const useCloseTab = (): (() => void) | undefined => {
  const open = useOpenTabs();
  const tab = useOpenTab();
  if (open === null || tab === null || open.tabs.length === 1) return undefined;
  return () => open.close(tab.id);
};

type Pending = {
  readonly move: TabMove<RouteLike>;
  /** The guard that stopped it: only that screen asks. */
  readonly blocker: () => boolean;
};

const DEFAULT_MAX_DEPTH = 50;

const settingsOf = <Route extends RouteLike>(
  { identity, isForm, limit }: TabsOptions<Route>,
  maxDepth: number
) => ({
  limit: Math.max(1, limit ?? TAB_LIMIT),
  isForm: (isForm ?? (() => false)) as (route: RouteLike) => boolean,
  rules: {
    identity: (identity ?? tabIdentity) as (route: RouteLike) => string,
    maxDepth: Math.max(1, maxDepth),
  } satisfies TabRules<RouteLike>,
});

/**
 * `NavigationProvider` with `tabs`: a screen opens in a tab, and another tab leaves it as it is.
 * Only what takes a screen away asks about what is typed in it: closing its tab, or another
 * screen in the same tab.
 */
const TabbedNavigationProvider = <Route extends RouteLike>({
  initial,
  maxDepth = DEFAULT_MAX_DEPTH,
  options,
  children,
}: {
  initial: Route;
  maxDepth?: number | undefined;
  options: TabsOptions<Route>;
  children: ReactNode;
}): ReactElement => {
  // The rules given last: a program may know them only after its first drawing.
  const given = useRef(settingsOf(options, maxDepth));
  useLayoutEffect(() => {
    given.current = settingsOf(options, maxDepth);
  }, [options, maxDepth]);
  const [state, setState] = useState<OpenTabs<RouteLike>>(() =>
    openTabs<RouteLike>(initial)
  );
  // Moves are decided by the last one, drawn or not yet.
  const latest = useRef(state);
  const [names, setNames] = useState<Readonly<Record<number, TabNames>>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const blockers = useRef(new Set<() => boolean>());
  const refusal = useRef<((route: RouteLike) => boolean) | null>(null);
  /** The move that waits for a save: where the screen's save goes comes before it. */
  const waiting = useRef<TabMove<RouteLike> | null>(null);
  /** The tab whose question is open: where its save would go is not gone to. */
  const leaving = useRef<number | null>(null);

  const commit = useCallback((next: OpenTabs<RouteLike>) => {
    latest.current = restTabs(next, given.current.limit, hasUnsavedWorkIn);
    setState(latest.current);
  }, []);
  const apply = useCallback(
    (move: TabMove<RouteLike>) =>
      commit(applyTabMove(latest.current, move, given.current.rules)),
    [commit]
  );
  const ask = useCallback((next: Pending | null) => {
    pendingRef.current = next;
    setPending(next);
  }, []);
  /** Asks about what is typed in a tab, on view, before `move` drops it. */
  const askTab = useCallback(
    (tab: number, move: TabMove<RouteLike>) => {
      apply({ kind: "show", tab });
      leaving.current = tab;
      const release = (): void => {
        leaving.current = null;
      };
      askBeforeLosingTab(
        tab,
        move.kind === "close",
        () => {
          release();
          apply(move);
        },
        release
      );
    },
    [apply]
  );

  /** Carries a move out, or asks about what is typed in the tab it would drop. */
  const decide = useCallback(
    (move: TabMove<RouteLike>) => {
      const before = latest.current;
      const { isForm, rules } = given.current;
      const after = applyTabMove(before, move, rules);
      const shown = shownTab(before).id;
      if (move.kind === "navigate" && after.trail === before.trail) return;
      if (
        move.kind === "navigate" &&
        move.from === shown &&
        isForm(shownTab(before).route) &&
        ![...blockers.current].some((blocker) => blocker())
      ) {
        apply({ ...move, kind: "replace" });
        return;
      }
      if (move.kind !== "close" && shownTab(after).id === shown) {
        for (const blocker of blockers.current)
          if (blocker()) {
            ask({ move, blocker });
            return;
          }
        apply(move);
        return;
      }
      const lost = lostTabs(before, after).find(hasUnsavedWorkIn);
      if (lost === undefined) apply(move);
      else askTab(lost, move);
    },
    [apply, ask, askTab]
  );
  const attempt = useCallback(
    (move: TabMove<RouteLike>) => {
      if (waiting.current !== null) {
        if (move.kind === "navigate") apply({ ...move, kind: "replace" });
        return;
      }
      const { current } = latest;
      const after = applyTabMove(current, move, given.current.rules);
      const isDropping =
        lostTabs(current, after).some(hasUnsavedWorkIn) ||
        (after.trail !== current.trail &&
          shownTab(after).id === shownTab(current).id &&
          [...blockers.current].some((blocker) => blocker()));
      if (isDropping) waiting.current = move;
      afterSaves(isDropping, () => {
        waiting.current = null;
        decide(move);
      });
    },
    [apply, decide]
  );

  const navigate = useCallback<Moves["navigate"]>(
    (route, from) => {
      if (from !== undefined && from === leaving.current) return;
      // The open screen stays as it is, and what is typed reaches it.
      if (refusal.current?.(route) === true) releaseEarlyInput();
      else
        attempt({
          kind: "navigate",
          route,
          ...(from === undefined ? {} : { from }),
        });
    },
    [attempt]
  );
  const replace = useCallback<Moves["replace"]>(
    (route, from) => {
      if (from !== undefined && from === leaving.current) return;
      const id = from ?? shownTab(latest.current).id;
      const tab = latest.current.tabs.find((each) => each.id === id);
      if (tab === undefined) return;
      const { rules } = given.current;
      // Another record is another name.
      if (rules.identity(tab.route) !== rules.identity(route))
        setNames((now) => {
          const others = { ...now };
          delete others[id];
          return others;
        });
      apply({ kind: "replace", route, from: id });
    },
    [apply]
  );
  const back = useCallback(() => attempt({ kind: "back" }), [attempt]);
  const show = useCallback(
    (tab: number) => {
      if (shownTab(latest.current).id !== tab) apply({ kind: "show", tab });
    },
    [apply]
  );
  const close = useCallback(
    (tab: number) => attempt({ kind: "close", tab }),
    [attempt]
  );

  const proceed = useCallback(() => {
    const current = pendingRef.current;
    if (current === null) return;
    ask(null);
    const { id } = shownTab(latest.current);
    // Drawn anew, so a screen that is also where the move leads drops what was typed.
    const moved = applyTabMove(
      latest.current,
      current.move,
      given.current.rules
    );
    commit(redrawTab(moved, id));
  }, [ask, commit]);
  const reset = useCallback<InternalNavigation["reset"]>(
    (route) => {
      const { current } = latest;
      const { rules } = given.current;
      const next = resetTab(current, route, rules, hasUnsavedWorkIn);
      if (next !== current) commit(next);
    },
    [commit]
  );
  const proceedAfter = useCallback(
    (save: () => Promise<boolean>) => {
      const current = pendingRef.current;
      if (current === null) return;
      // Closed first: the field a refused save goes to takes the focus.
      flushSync(() => ask(null));
      waiting.current = current.move;
      void save().then((isSaved) => {
        waiting.current = null;
        if (isSaved) apply(current.move);
      });
    },
    [apply, ask]
  );
  const stay = useCallback(() => ask(null), [ask]);
  const addBlocker = useCallback(
    (blocker: () => boolean) => {
      blockers.current.add(blocker);
      return () => {
        blockers.current.delete(blocker);
        if (pendingRef.current?.blocker === blocker) ask(null);
      };
    },
    [ask]
  );
  const setRefusal = useCallback<InternalNavigation["setRefusal"]>(
    (refuses) => {
      refusal.current = refuses;
    },
    []
  );
  const name = useCallback<Moves["name"]>((id, title, isOwn) => {
    const key = isOwn ? "own" : "page";
    setNames((now) =>
      now[id]?.[key] === title
        ? now
        : { ...now, [id]: { ...now[id], [key]: title } }
    );
  }, []);

  const canGoBack = state.trail.length > 1;
  const moves = useMemo<Moves>(
    () => ({
      navigate,
      replace,
      back,
      canGoBack,
      // Only a move inside the open tab waits for its screen.
      pending: (pending?.move ?? null) as NavigationMove<RouteLike> | null,
      pendingBlocker: pending?.blocker ?? null,
      proceed,
      proceedAfter,
      reset,
      stay,
      addBlocker,
      setRefusal,
      show,
      name,
    }),
    [
      navigate,
      replace,
      back,
      canGoBack,
      pending,
      proceed,
      proceedAfter,
      reset,
      stay,
      addBlocker,
      setRefusal,
      show,
      name,
    ]
  );
  const { id: shown, route } = shownTab(state);
  const shell = useMemo<InternalNavigation>(
    () => ({
      ...moves,
      route,
      drops: 0,
      navigate: (to) => moves.navigate(to),
      replace: (to) => moves.replace(to),
    }),
    [moves, route]
  );
  const view = useMemo<OpenTabsView<RouteLike>>(
    () => ({
      tabs: state.tabs,
      shown,
      titleOf: (id) => names[id]?.own ?? names[id]?.page,
      show,
      close,
    }),
    [state.tabs, shown, names, show, close]
  );
  return (
    <NavigationContext.Provider value={shell}>
      <MovesContext.Provider value={moves}>
        <OpenTabsContext.Provider value={view}>
          {children}
        </OpenTabsContext.Provider>
      </MovesContext.Provider>
    </NavigationContext.Provider>
  );
};

/** What stands in a tab sees that tab's route, and moves from it. */
const TabScope = ({
  tab: { id, kept, route },
  children,
}: {
  tab: OpenTab<RouteLike>;
  children: ReactNode;
}): ReactElement => {
  const moves = useContext(MovesContext) as Moves; // drawn only under the provider
  const navigation = useMemo<InternalNavigation>(
    () => ({
      ...moves,
      route,
      drops: 0,
      navigate: (to) => moves.navigate(to, id),
      replace: (to) => moves.replace(to, id),
    }),
    [id, moves, route]
  );
  const { name, show } = moves;
  const scope = useMemo<OpenTabScope>(
    () => ({
      id,
      kept,
      show: () => show(id),
      name: (title, isOwn) => name(id, title, isOwn),
    }),
    [id, kept, name, show]
  );
  return (
    <NavigationContext.Provider value={navigation}>
      <OpenTabContext.Provider value={scope}>
        {children}
      </OpenTabContext.Provider>
    </NavigationContext.Provider>
  );
};

export type { OpenTabsView, TabsOptions };
export {
  MovesContext,
  TabbedNavigationProvider,
  TabScope,
  useCloseTab,
  useOpenTabs,
};
