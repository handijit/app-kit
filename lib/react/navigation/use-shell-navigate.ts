import type { RouteLike } from "@handijitcom/app-kit";
import { useContext } from "react";

import { useNavigation } from "./navigation";
import { MovesContext } from "./tabbed-navigation";

/**
 * Opens a screen as the menu does, whatever became of the tab it is asked from: for a button the user
 * presses outside the screen ("Kaydı aç", "Geri al" in a notice), whose tab may be closed or behind
 * another by then. A screen that goes on by itself uses `useNavigation`, which moves nobody then.
 */
const useShellNavigate = <Route extends RouteLike>(): ((
  route: Route
) => void) => {
  const { navigate } = useNavigation<Route>();
  const moves = useContext(MovesContext);
  // Without the tab it stands in, the move is the shell's own.
  return moves === null ? navigate : (route) => moves.navigate(route);
};

export { useShellNavigate };
