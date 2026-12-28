import { useCallback, useInsertionEffect, useRef } from "react";

import type { RouteLike } from "@handijitcom/app-kit";

import { useNavigation } from "./navigation";

/**
 * `land(route, how?)`: opens what a finished save, a removal or any awaited step leads to (8.13), only
 * while the component that waited is still on screen: whoever opened another page meanwhile stays
 * there. In a tab (`NavigationProvider` `tabs`) that is behind another it goes on in its own tab and takes
 * nobody with it. `replace` puts the route in place of the current one. Call it before the state that takes
 * the component away (a dialog's own close).
 */
const useLanding = <Route extends RouteLike = RouteLike>(): ((
  to: Route,
  how?: "navigate" | "replace"
) => void) => {
  const { navigate, replace } = useNavigation<Route>();
  const isDrawn = useRef(false);
  // An insertion effect, for it stays while the tab is behind another.
  useInsertionEffect(() => {
    isDrawn.current = true;
    return () => {
      isDrawn.current = false;
    };
  }, []);
  return useCallback(
    (to, how = "navigate") => {
      if (isDrawn.current) (how === "replace" ? replace : navigate)(to);
    },
    [navigate, replace]
  );
};

export { useLanding };
