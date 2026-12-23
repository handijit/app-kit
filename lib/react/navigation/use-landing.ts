import { useCallback } from "react";

import type { RouteLike } from "@handijitcom/app-kit";

import { useOnScreen } from "../platform/use-on-screen";
import { useNavigation } from "./navigation";

/**
 * `land(route, how?)`: opens what a finished save, a removal or any awaited step leads to (8.13), only
 * while the component that waited is still on screen: whoever opened another page meanwhile stays
 * there. `replace` puts the route in place of the current one. Call it before the state that takes
 * the component away (a dialog's own close).
 */
const useLanding = <Route extends RouteLike = RouteLike>(): ((
  to: Route,
  how?: "navigate" | "replace"
) => void) => {
  const { navigate, replace } = useNavigation<Route>();
  const isOnScreen = useOnScreen();
  return useCallback(
    (to, how = "navigate") => {
      if (isOnScreen()) (how === "replace" ? replace : navigate)(to);
    },
    [isOnScreen, navigate, replace]
  );
};

export { useLanding };
