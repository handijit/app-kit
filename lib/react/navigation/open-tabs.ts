import { sameRoute, standsAt } from "@handijitcom/app-kit";
import type { RouteLike } from "@handijitcom/app-kit";

/**
 * A screen that stays open while another is on view. What it shows lives in its components; `route`
 * is where it stands, `kept` what it had chosen (a search, a filter) for when it is drawn anew.
 */
type OpenTab<Route extends RouteLike> = {
  readonly id: number;
  readonly route: Route;
  /** Another number draws the tab's screen anew: what was typed and chosen in it goes. */
  readonly round: number;
  /** Grows with every look at a tab: the smallest was looked at longest ago. */
  readonly seen: number;
  /** Its screen is not kept: over the limit, drawn anew from `route` and `kept` when shown. */
  readonly isResting: boolean;
  readonly kept: Map<string, unknown>;
};

/** A place Back returns to: a tab, as it stood then. */
type Visit<Route extends RouteLike> = {
  readonly tab: number;
  readonly route: Route;
  readonly round: number;
};

/** The open tabs in the order they were opened, and the way through them; its end is on view. */
type OpenTabs<Route extends RouteLike> = {
  readonly tabs: readonly OpenTab<Route>[];
  readonly trail: readonly Visit<Route>[];
  readonly next: number;
};

/** `from`: the tab whose screen asks for it; without one the shell does (the menu, the bar). */
type TabMove<Route extends RouteLike> =
  | { readonly kind: "navigate"; readonly route: Route; readonly from?: number }
  | { readonly kind: "replace"; readonly route: Route; readonly from?: number }
  | { readonly kind: "back" }
  | { readonly kind: "show"; readonly tab: number }
  | { readonly kind: "close"; readonly tab: number };

type TabRules<Route extends RouteLike> = {
  /** What makes two routes one tab. */
  readonly identity: (route: Route) => string;
  /** The most steps kept for Back. */
  readonly maxDepth: number;
};

/** The most screens kept as they are. */
const TAB_LIMIT = 20;

/** One tab for each view, and for each record of a view whose routes carry an `id`. */
const tabIdentity = (route: RouteLike): string => {
  if (!("id" in route)) return route.view;
  const { id } = route as { readonly id?: unknown };
  return `${route.view}:${id === null || id === undefined ? "" : String(id)}`;
};

const openTabs = <Route extends RouteLike>(route: Route): OpenTabs<Route> => ({
  tabs: [
    { id: 0, route, round: 0, seen: 1, isResting: false, kept: new Map() },
  ],
  trail: [{ tab: 0, route, round: 0 }],
  next: 1,
});

const lastVisit = <Route extends RouteLike>({
  trail,
}: OpenTabs<Route>): Visit<Route> => trail[trail.length - 1] as Visit<Route>;

/** The tab on view. */
const shownTab = <Route extends RouteLike>(
  state: OpenTabs<Route>
): OpenTab<Route> => {
  const { tab } = lastVisit(state);
  return state.tabs.find(({ id }) => id === tab) as OpenTab<Route>;
};

/** Drawn anew, a screen starts without what was chosen in it. */
const redrawn = <Route extends RouteLike>(
  tab: OpenTab<Route>,
  route: Route
): OpenTab<Route> => ({
  ...tab,
  route,
  round: tab.round + 1,
  kept: new Map(),
});

const withTab = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  tab: OpenTab<Route>
): OpenTabs<Route> => ({
  ...state,
  tabs: state.tabs.map((each) => (each.id === tab.id ? tab : each)),
});

/** Puts a tab on view as a step of its own; the same place twice is one step. */
const visited = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  { id, round, route }: OpenTab<Route>,
  maxDepth: number
): OpenTabs<Route> => {
  const last = state.trail[state.trail.length - 1];
  const seen = Math.max(...state.tabs.map((tab) => tab.seen)) + 1;
  return {
    ...state,
    tabs: state.tabs.map((tab) =>
      tab.id === id ? { ...tab, seen, isResting: false } : tab
    ),
    trail:
      last?.tab === id && last.round === round && sameRoute(last.route, route)
        ? state.trail
        : [...state.trail, { tab: id, route, round }].slice(-maxDepth),
  };
};

/** Without a tab; the one looked at before it comes on view, else its neighbour. */
const closed = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  tab: number,
  maxDepth: number
): OpenTabs<Route> => {
  const at = state.tabs.findIndex(({ id }) => id === tab);
  if (at === -1 || state.tabs.length === 1) return state;
  const tabs = state.tabs.filter(({ id }) => id !== tab);
  const trail = state.trail
    .filter((visit) => visit.tab !== tab)
    .filter(
      (visit, index, all) =>
        index === 0 || !sameRoute(visit, all[index - 1] as Visit<Route>)
    );
  const rest = { ...state, tabs, trail };
  if (lastVisit(state).tab !== tab) return rest;
  const before = trail[trail.length - 1];
  const shown = (tabs.find(({ id }) => id === before?.tab) ??
    tabs[Math.max(0, at - 1)]) as OpenTab<Route>;
  // As it stands now: it may have gone on since it was looked at.
  return visited({ ...rest, trail: trail.slice(0, -1) }, shown, maxDepth);
};

const navigated = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  { from, route }: { readonly route: Route; readonly from?: number },
  { identity, maxDepth }: TabRules<Route>
): OpenTabs<Route> => {
  const open = state.tabs.find(
    (tab) => identity(tab.route) === identity(route)
  );
  if (open === undefined) {
    const tab: OpenTab<Route> = {
      id: state.next,
      route,
      round: 0,
      seen: 0,
      isResting: false,
      kept: new Map(),
    };
    return visited(
      { ...state, tabs: [...state.tabs, tab], next: state.next + 1 },
      tab,
      maxDepth
    );
  }
  if (standsAt(open.route, route)) return visited(state, open, maxDepth);
  // Asked by its own screen it goes on there; asked from elsewhere it opens on what was asked.
  const moved = from === open.id ? { ...open, route } : redrawn(open, route);
  return visited(withTab(state, moved), moved, maxDepth);
};

const replaced = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  { from, route }: { readonly route: Route; readonly from?: number },
  { identity, maxDepth }: TabRules<Route>
): OpenTabs<Route> => {
  const shown = lastVisit(state).tab;
  const tab = state.tabs.find(({ id }) => id === (from ?? shown));
  if (tab === undefined) return state;
  const other = state.tabs.find(
    ({ id, route: its }) => id !== tab.id && identity(its) === identity(route)
  );
  if (other !== undefined) {
    // A deleted record goes back to its list, which is open: one tab of it is enough.
    const next = standsAt(other.route, route) ? other : redrawn(other, route);
    const met =
      tab.id === shown
        ? visited(withTab(state, next), next, maxDepth)
        : withTab(state, next);
    return closed(met, tab.id, maxDepth);
  }
  const was = identity(tab.route);
  const isSame = was === identity(route);
  const last = state.trail.length - 1;
  return {
    ...withTab(state, { ...tab, route }),
    // A new record that was saved is that record wherever Back finds it.
    trail: state.trail.map((visit, index) =>
      visit.tab === tab.id &&
      (index === last || (!isSame && identity(visit.route) === was))
        ? { ...visit, route }
        : visit
    ),
  };
};

const wentBack = <Route extends RouteLike>(
  state: OpenTabs<Route>
): OpenTabs<Route> => {
  if (state.trail.length === 1) return state;
  const trail = state.trail.slice(0, -1);
  const visit = trail[trail.length - 1] as Visit<Route>;
  const tab = state.tabs.find(({ id }) => id === visit.tab) as OpenTab<Route>;
  const next =
    visit.round === tab.round
      ? { ...tab, route: visit.route }
      : redrawn(tab, visit.route);
  return visited(
    withTab({ ...state, trail: trail.slice(0, -1) }, next),
    next,
    trail.length
  );
};

/** Draws the tab's screen anew where it stands: what was typed in it was given up. */
const redrawTab = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  id: number
): OpenTabs<Route> => {
  const tab = state.tabs.find((each) => each.id === id);
  if (tab === undefined) return state;
  const next = redrawn(tab, tab.route);
  return {
    ...withTab(state, next),
    trail: state.trail.map((visit) =>
      visit.tab === id && visit.round === tab.round
        ? { ...visit, round: next.round }
        : visit
    ),
  };
};

/**
 * The state with an open tab put back to what `route` says, for a screen that must be seen as it opens
 * (a guided tour): a section the route does not name is its first again. One that is `isHeld` (something is
 * typed in it) is left as it is, and a route that names another section is the move's own business.
 */
const resetTab = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  route: Route,
  { identity }: TabRules<Route>,
  isHeld: (tab: number) => boolean
): OpenTabs<Route> => {
  const tab = state.tabs.find(
    (each) => identity(each.route) === identity(route)
  );
  return tab === undefined ||
    sameRoute(tab.route, route) ||
    !standsAt(tab.route, route) ||
    isHeld(tab.id)
    ? state
    : withTab(state, redrawn(tab, route));
};

/** The tabs after a move. What cannot be done (closing the only tab) changes nothing. */
const applyTabMove = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  move: TabMove<Route>,
  rules: TabRules<Route>
): OpenTabs<Route> => {
  switch (move.kind) {
    case "navigate":
      // A screen that is no longer on view takes nobody with it: it goes on where it is.
      return move.from !== undefined && move.from !== lastVisit(state).tab
        ? replaced(state, move, rules)
        : navigated(state, move, rules);
    case "replace":
      return replaced(state, move, rules);
    case "back":
      return wentBack(state);
    case "show": {
      const tab = state.tabs.find(({ id }) => id === move.tab);
      return tab === undefined ? state : visited(state, tab, rules.maxDepth);
    }
    case "close":
      return closed(state, move.tab, rules.maxDepth);
  }
};

/**
 * Over the limit the tabs looked at longest ago rest, those `isHeld` (something is typed in them)
 * never: they are kept beside the limit.
 */
const restTabs = <Route extends RouteLike>(
  state: OpenTabs<Route>,
  limit: number,
  isHeld: (tab: number) => boolean
): OpenTabs<Route> => {
  const drawn = state.tabs.filter(({ isResting }) => !isResting);
  if (drawn.length <= limit) return state;
  const over = new Set(
    drawn
      .toSorted((one, other) => other.seen - one.seen)
      .slice(limit)
      .map(({ id }) => id)
      .filter((id) => !isHeld(id))
  );
  return {
    ...state,
    tabs: state.tabs.map((tab) =>
      over.has(tab.id) ? { ...tab, isResting: true } : tab
    ),
  };
};

/** The tabs whose screens a move takes away or draws anew. */
const lostTabs = <Route extends RouteLike>(
  before: OpenTabs<Route>,
  after: OpenTabs<Route>
): readonly number[] =>
  before.tabs
    .filter(
      ({ id, round }) =>
        after.tabs.find((tab) => tab.id === id)?.round !== round
    )
    .map(({ id }) => id);

export type { OpenTab, OpenTabs, TabMove, TabRules, Visit };
export {
  applyTabMove,
  lostTabs,
  openTabs,
  redrawTab,
  resetTab,
  restTabs,
  shownTab,
  TAB_LIMIT,
  tabIdentity,
};
