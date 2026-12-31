import type { NavigationMove, RouteLike } from "@handijitcom/app-kit";
import { createContext } from "react";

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
  /**
   * Puts the open tab of a route back to what the route says, unless something is typed in it: a screen
   * left on another section is on its first again. Without tabs a route says it by itself.
   */
  reset: (route: RouteLike) => void;
  /** Sets which routes are not opened now (`useRefusedRoutes`); null: every route opens. */
  setRefusal: (refuses: ((route: RouteLike) => boolean) | null) => void;
};

const NavigationContext = createContext<InternalNavigation | null>(null);

export type { InternalNavigation, Navigation };
export { NavigationContext };
