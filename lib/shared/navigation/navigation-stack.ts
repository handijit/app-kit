/** What every route has: the name of its screen. Parameters are the program's own. */
type RouteLike = { readonly view: string };

/** One way to move: forward to a route, in place of the current one, or back. */
type NavigationMove<Route extends RouteLike> =
  | { readonly kind: "navigate"; readonly route: Route }
  | { readonly kind: "replace"; readonly route: Route }
  | { readonly kind: "back" };

type ApplyMoveOptions<Route extends RouteLike> = {
  /** The most routes kept for Back (default 50); the oldest go first. */
  maxDepth?: number;
  /** Whether two routes are the same screen with the same parameters (default `sameRoute`). */
  isSame?: (a: Route, b: Route) => boolean;
};

const DEFAULT_MAX_DEPTH = 50;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" &&
  value !== null &&
  Object.getPrototypeOf(value) === Object.prototype;

/**
 * Deep equality of route parameters (plain objects, arrays, primitives), whatever order their
 * keys were written in. A key set to `undefined` counts as absent, as it does in JSON.
 */
const sameRoute = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameRoute(item, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysOf = (value: Record<string, unknown>): string[] =>
      Object.keys(value).filter((key) => value[key] !== undefined);
    const keys = keysOf(a);
    return (
      keys.length === keysOf(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && sameRoute(a[key], b[key]))
    );
  }
  return false;
};

/** Whether a screen already stands where `route` asks: what it does not say is left as it is. */
const standsAt = (current: RouteLike, route: RouteLike): boolean =>
  Object.entries(route).every(
    ([name, value]) =>
      value === undefined ||
      sameRoute((current as Record<string, unknown>)[name], value)
  );

/**
 * The stack after a move. Navigating to the route already on top changes nothing (a second
 * click on the same section adds no step to Back); Back on the first route stays there.
 */
const applyMove = <Route extends RouteLike>(
  stack: readonly Route[],
  move: NavigationMove<Route>,
  {
    maxDepth = DEFAULT_MAX_DEPTH,
    isSame = sameRoute,
  }: ApplyMoveOptions<Route> = {}
): readonly Route[] => {
  if (move.kind === "back")
    return stack.length > 1 ? stack.slice(0, -1) : stack;
  if (move.kind === "replace") return [...stack.slice(0, -1), move.route];
  const current = stack[stack.length - 1];
  if (current !== undefined && isSame(current, move.route)) return stack;
  // An out-of-range depth (0, negative, NaN) falls back to the default, never to "no history".
  const depth = maxDepth >= 1 ? Math.floor(maxDepth) : DEFAULT_MAX_DEPTH;
  const next = [...stack, move.route];
  return next.length > depth ? next.slice(-depth) : next;
};

type RouteIdentityOptions<Route extends RouteLike> = {
  /** The views that show one record (or a new one, id null or absent). */
  recordViews: readonly Route["view"][];
  /** What else makes a record screen another screen: a new document of another kind. */
  qualify?: (route: Route) => string;
};

/**
 * What makes a screen a different screen: the view, and for a record view the record (a new
 * one counts as its own record). Keying the screen by it makes "new order" from an open order
 * start empty instead of keeping that order; selecting a row of a list stays one screen.
 */
const createRouteIdentity = <Route extends RouteLike>({
  recordViews,
  qualify,
}: RouteIdentityOptions<Route>): ((route: Route) => string) => {
  const records: ReadonlySet<string> = new Set(recordViews);
  return (route) => {
    if (!records.has(route.view)) return route.view;
    const id = (route as { readonly id?: unknown }).id;
    const suffix = qualify === undefined ? "" : qualify(route);
    return `${route.view}:${id === null || id === undefined ? "new" : String(id)}${suffix === "" ? "" : `:${suffix}`}`;
  };
};

export type {
  ApplyMoveOptions,
  NavigationMove,
  RouteIdentityOptions,
  RouteLike,
};
export { applyMove, createRouteIdentity, sameRoute, standsAt };
