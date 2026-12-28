import type { NavigationMove, RouteLike } from "@handijitcom/app-kit";
import { applyMove, sameRoute } from "@handijitcom/app-kit";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactElement, ReactNode } from "react";
import { flushSync } from "react-dom";

import {
  armEarlyInput,
  releaseEarlyInput,
} from "../early-input/early-input-store";
import { useEarlyInput } from "../early-input/use-early-input";
import {
  saveUnsavedWork,
  useCanSaveUnsavedWork,
  useUnsavedWork,
} from "../unsaved-work/unsaved-work";
import type { SaveWork } from "../unsaved-work/unsaved-work";

/** Where the user is, the way back, and the leave guard. */
type Navigation<Route extends RouteLike> = {
  /** The screen on top. */
  route: Route;
  /**
   * Opens a route over the current one (Back returns). Stopped by a leave guard. The route already
   * open is no move: nothing is asked and what is typed stays.
   */
  navigate: (route: Route) => void;
  /** Puts a route in place of the current one (after a save: new record → its id). Never stopped. */
  replace: (route: Route) => void;
  /** Returns to the previous route. Stopped by a leave guard. */
  back: () => void;
  /** Whether there is a previous route. */
  canGoBack: boolean;
  /** The move a leave guard stopped, waiting for the user's answer. */
  pending: NavigationMove<Route> | null;
  /** Carries the stopped move out. */
  proceed: () => void;
  /** Drops the stopped move. */
  stay: () => void;
  /** Adds a function that stops moves while it returns true; returns its removal. */
  addBlocker: (blocker: () => boolean) => () => void;
};

type NavigationProviderProps<Route extends RouteLike> = {
  /** The first screen. */
  initial: Route;
  /** The most routes kept for Back (default 50). */
  maxDepth?: number;
  /** Whether two routes are the same (default: deep equality of their parameters). */
  isSame?: (a: Route, b: Route) => boolean;
  /** The program. */
  children: ReactNode;
};

type LeaveGuard = {
  /** This guard stopped a move: show "Yazdıklarınız kaydedilmedi". */
  isAsking: boolean;
  /** Leave anyway: the stopped move is carried out. */
  proceed: () => void;
  /** Stay on the screen. */
  stay: () => void;
  /**
   * Saves by the screen's own save, then carries the stopped move out; a refused save keeps the
   * screen. Null when something unsaved on view gave no save.
   */
  saveAndProceed: (() => void) | null;
  /** Lets the next move through without asking (the screen's own "leave anyway"). */
  release: () => void;
};

type Pending<Route extends RouteLike> = {
  move: NavigationMove<Route>;
  /** The guard that stopped it: only that screen asks. */
  blocker: () => boolean;
};

/** The context's value: the public navigation and which guard stopped the pending move. */
type InternalNavigation = Navigation<RouteLike> & {
  pendingBlocker: (() => boolean) | null;
  /**
   * How many times unsaved changes were left behind on an answer. The shell draws its content anew
   * with each, so a screen that is also where the move leads (another section of Ayarlar) drops them.
   */
  drops: number;
  /** Closes the question and carries the stopped move out once `save` answers true. */
  proceedAfter: (save: () => Promise<boolean>) => void;
  /** Sets which routes are not opened now (`useRefusedRoutes`); null: every route opens. */
  setRefusal: (refuses: ((route: RouteLike) => boolean) | null) => void;
};

const NavigationContext = createContext<InternalNavigation | null>(null);

/**
 * The navigation of a program without a URL bar and without a router: a screen is a name and a
 * few parameters, and Back returns the way the user came. A screen with unsaved changes stops
 * every way out (the sidebar, a shortcut, Back, the command palette) through `useLeaveGuard`.
 */
const NavigationProvider = <Route extends RouteLike>({
  initial,
  maxDepth,
  isSame = sameRoute,
  children,
}: NavigationProviderProps<Route>): ReactElement => {
  const [stack, setStack] = useState<readonly Route[]>(() => [initial]);
  const [drops, setDrops] = useState(0);
  const [pending, setPending] = useState<Pending<Route> | null>(null);
  const pendingRef = useRef<Pending<Route> | null>(null);
  const blockers = useRef(new Set<() => boolean>());
  const refusal = useRef<((route: RouteLike) => boolean) | null>(null);
  const options = useRef({ maxDepth, isSame });
  useEffect(() => {
    options.current = { maxDepth, isSame };
  }, [maxDepth, isSame]);
  const route = stack[stack.length - 1] as Route;
  const open = useRef(route);
  useLayoutEffect(() => {
    open.current = route;
  }, [route]);

  const apply = useCallback((move: NavigationMove<Route>) => {
    setStack((previous) => applyMove(previous, move, options.current));
  }, []);

  // The stopped move while the screen saves before it. Many a save ends by going somewhere itself
  // (to the new record, back to the list): the way the user asked for comes after it.
  const waiting = useRef<NavigationMove<Route>["kind"] | null>(null);

  const ask = useCallback((next: Pending<Route> | null) => {
    pendingRef.current = next;
    setPending(next);
  }, []);

  const attempt = useCallback(
    (move: NavigationMove<Route>) => {
      if (
        move.kind === "navigate" &&
        options.current.isSame(open.current, move.route)
      )
        return;
      if (waiting.current !== null) {
        // The saved record stands where its form stood; one Back is enough.
        if (move.kind === "navigate")
          apply({ kind: "replace", route: move.route });
        else if (waiting.current !== "back") apply(move);
        return;
      }
      for (const blocker of blockers.current) {
        if (blocker()) {
          ask({ move, blocker });
          return;
        }
      }
      apply(move);
    },
    [apply, ask]
  );

  const navigate = useCallback(
    (route: Route) => {
      // The open screen stays as it is, and what is typed reaches it.
      if (refusal.current?.(route) === true) releaseEarlyInput();
      else attempt({ kind: "navigate", route });
    },
    [attempt]
  );
  const setRefusal = useCallback<InternalNavigation["setRefusal"]>(
    (refuses) => {
      refusal.current = refuses;
    },
    []
  );
  const replace = useCallback(
    (route: Route) => apply({ kind: "replace", route }),
    [apply]
  );
  const back = useCallback(() => attempt({ kind: "back" }), [attempt]);
  // Read from a ref, outside any state updater: React may run an updater twice (StrictMode
  // does in development), which applied the stopped Back twice and skipped a screen.
  const proceed = useCallback(() => {
    const current = pendingRef.current;
    if (current === null) return;
    ask(null);
    setDrops((count) => count + 1);
    apply(current.move);
  }, [apply, ask]);
  const proceedAfter = useCallback(
    (save: () => Promise<boolean>) => {
      const current = pendingRef.current;
      if (current === null) return;
      // Closed first: the field a refused save goes to takes the focus.
      flushSync(() => ask(null));
      waiting.current = current.move.kind;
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
        // A screen that goes away takes its question with it.
        if (pendingRef.current?.blocker === blocker) ask(null);
      };
    },
    [ask]
  );

  const value = useMemo<
    Navigation<Route> & Omit<InternalNavigation, keyof Navigation<RouteLike>>
  >(
    () => ({
      route,
      navigate,
      replace,
      back,
      canGoBack: stack.length > 1,
      pending: pending?.move ?? null,
      pendingBlocker: pending?.blocker ?? null,
      drops,
      proceed,
      proceedAfter,
      stay,
      addBlocker,
      setRefusal,
    }),
    [
      route,
      stack.length,
      navigate,
      replace,
      back,
      pending,
      drops,
      proceed,
      proceedAfter,
      stay,
      addBlocker,
      setRefusal,
    ]
  );
  return (
    <NavigationContext.Provider value={value as unknown as InternalNavigation}>
      {children}
    </NavigationContext.Provider>
  );
};

/** Changes when unsaved changes were left behind: the key of what holds the screens. */
const useDrops = (): number => (useNavigation() as InternalNavigation).drops;

/** The navigation of the nearest `NavigationProvider`, or null outside one. */
const useOptionalNavigation = <
  Route extends RouteLike = RouteLike,
>(): Navigation<Route> | null =>
  useContext(NavigationContext) as unknown as Navigation<Route> | null;

/** The navigation of the nearest `NavigationProvider`; throws outside one. */
const useNavigation = <
  Route extends RouteLike = RouteLike,
>(): Navigation<Route> => {
  const navigation = useOptionalNavigation<Route>();
  if (navigation === null) {
    throw new Error(
      "useNavigation: no NavigationProvider above this component; wrap the program in one"
    );
  }
  return navigation;
};

/**
 * Stops every way out of a screen while `isDirty`, and tells the screen when a move waits for
 * its answer. Several guards may be mounted at once (a screen and a drawer in it): the first
 * dirty one asks, and each removes only its own stop when it goes away. `save`: the screen's own
 * save, for the question's "Kaydet ve çık" (`LeaveQuestion`).
 */
const useLeaveGuard = (isDirty: boolean, save?: SaveWork): LeaveGuard => {
  useNavigation();
  return useOptionalLeaveGuard(isDirty, save) as LeaveGuard;
};

/**
 * `useLeaveGuard` for a part that is also drawn outside a `NavigationProvider`: there it stops
 * nothing, never asks, and has no `proceed` or `stay`.
 */
const useOptionalLeaveGuard = (
  isDirty: boolean,
  save?: SaveWork
): Pick<LeaveGuard, "isAsking" | "release" | "saveAndProceed"> & {
  /** Takes `release` back: what was to leave did not. */
  hold: () => void;
} & Partial<Pick<LeaveGuard, "proceed" | "stay">> => {
  const canSave = useCanSaveUnsavedWork();
  const navigation = useOptionalNavigation() as InternalNavigation | null;
  const addBlocker = navigation?.addBlocker;
  const dirty = useRef(isDirty);
  const released = useRef(false);
  const [blocker] = useState(() => () => dirty.current && !released.current);
  const release = useCallback(() => {
    // Let through while clean, the next changes would go without a question.
    if (dirty.current) released.current = true;
  }, []);
  const hold = useCallback(() => {
    released.current = false;
  }, []);
  // The session's exits (a change of user, closing the window) ask before dropping it too. A save
  // that ends by going somewhere is not asked about what it has just saved.
  useUnsavedWork(
    isDirty,
    save === undefined
      ? undefined
      : async () => {
          release();
          try {
            return await save();
          } finally {
            hold();
          }
        }
  );
  useEffect(() => {
    dirty.current = isDirty;
    if (!isDirty) released.current = false;
  }, [isDirty]);
  useEffect(() => addBlocker?.(blocker), [addBlocker, blocker]);
  return {
    isAsking: navigation?.pendingBlocker === blocker,
    proceed: navigation?.proceed,
    stay: navigation?.stay,
    saveAndProceed:
      navigation === null || !canSave
        ? null
        : () => navigation.proceedAfter(saveUnsavedWork),
    release,
    hold,
  };
};

/**
 * While mounted, `navigate` does not open a route `refuses` returns true for: whatever asked (a
 * key, a help article's link, a notice's button, a search hit), the open screen stays. `refuses`
 * says why to the user. The latest one is asked, at the move itself.
 */
const useRefusedRoutes = <Route extends RouteLike>(
  refuses: (route: Route) => boolean
): void => {
  const { setRefusal } = useNavigation() as InternalNavigation;
  useLayoutEffect(() => {
    setRefusal(refuses as (route: RouteLike) => boolean);
    return () => setRefusal(null);
  }, [refuses, setRefusal]);
};

/** The provider and hooks typed for a program's own `Route` union. */
type TypedNavigation<Route extends RouteLike> = {
  NavigationProvider: (props: NavigationProviderProps<Route>) => ReactElement;
  useNavigation: () => Navigation<Route>;
  useLeaveGuard: (isDirty: boolean, save?: SaveWork) => LeaveGuard;
  /**
   * Arms or releases the holder of early keys for the route on view (`useEarlyInput`): call it
   * once, in the component that draws the current screen.
   */
  useRouteEarlyInput: (route: Route) => void;
};

/** How a program's routes meet the holder of early keys. */
type CreateNavigationOptions<Route extends RouteLike> = {
  /**
   * The screens that open to be typed into (a new record's name, a scan bar): a move to one
   * arms the holder of early keys at once, in the task of the key or click that moved, so the
   * keys typed while it mounts reach its field. Default: none.
   */
  takesEarlyInput?: (route: Route) => boolean;
  /** What makes a screen another screen (`createRouteIdentity`). Default: its view. */
  identity?: (route: Route) => string;
};

/**
 * The navigation typed for a program's routes: `const { NavigationProvider, useNavigation } =
 * createNavigation<Route>({ takesEarlyInput })`. Every pair shares one context, so the kit's
 * own components (`AppShell`, `Page`) see the same navigation.
 */
const createNavigation = <Route extends RouteLike>({
  takesEarlyInput = () => false,
  identity = (route) => route.view,
}: CreateNavigationOptions<Route> = {}): TypedNavigation<Route> => ({
  NavigationProvider: (props) => <NavigationProvider<Route> {...props} />,
  useNavigation: () => {
    const kit = useNavigation<Route>();
    const { navigate, replace } = kit;
    // As stable as the kit's own moves: screens list them in their effects' dependencies.
    const moves = useMemo(
      () => ({
        navigate: (route: Route) => {
          if (takesEarlyInput(route)) armEarlyInput();
          navigate(route);
        },
        replace: (route: Route) => {
          if (takesEarlyInput(route)) armEarlyInput();
          replace(route);
        },
      }),
      [navigate, replace]
    );
    return { ...kit, ...moves };
  },
  useLeaveGuard,
  useRouteEarlyInput: (route) => {
    useEarlyInput(identity(route), takesEarlyInput(route));
  },
});

export type {
  CreateNavigationOptions,
  LeaveGuard,
  Navigation,
  NavigationProviderProps,
  TypedNavigation,
};
export {
  createNavigation,
  NavigationProvider,
  useDrops,
  useLeaveGuard,
  useNavigation,
  useOptionalLeaveGuard,
  useOptionalNavigation,
  useRefusedRoutes,
};
