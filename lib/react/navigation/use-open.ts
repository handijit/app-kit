import type { RouteLike } from "@handijitcom/app-kit";

import { useNavigation } from "./navigation";

/**
 * `open(view, id)`: what opens that record's page, for a `Reference` or a table's name cell;
 * nothing without an id (TASARIM §6: every record named on a screen leads to its page).
 */
const useOpen = <Route extends RouteLike>(): ((
  view: Route["view"],
  id: string | null | undefined
) => (() => void) | undefined) => {
  const navigation = useNavigation<Route>();
  return (view, id) =>
    id === null || id === undefined || id === ""
      ? undefined
      : () => navigation.navigate({ view, id } as unknown as Route);
};

export { useOpen };
