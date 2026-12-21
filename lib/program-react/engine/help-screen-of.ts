import type { RouteLike } from "@handijitcom/app-kit";

/** The part of a menu item the help reads. */
type HelpMenuItem = {
  readonly id: string;
  readonly route: RouteLike;
  /** The other screens the item is current on (a record's page under its list). */
  readonly matches?: readonly string[];
};

/**
 * `ProgramFrame`'s `helpScreenOf` out of the menu itself (7.2): a screen's help topic is the id of
 * the menu item it belongs to, a record's page its list's; a screen outside the menu is its own
 * topic. The sidebar's mark and the help cannot disagree.
 */
const createHelpScreenOf =
  (items: readonly HelpMenuItem[]) =>
  (route: RouteLike): string =>
    (
      items.find((item) => item.route.view === route.view) ??
      items.find((item) => item.matches?.includes(route.view))
    )?.id ?? route.view;

export type { HelpMenuItem };
export { createHelpScreenOf };
