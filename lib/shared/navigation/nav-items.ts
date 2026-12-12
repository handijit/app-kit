import type { RouteLike } from "./navigation-stack";

/** A section of the sidebar. The React entry adds an icon. */
type NavItemBase<Route extends RouteLike> = {
  /** Unique among the items: the React key and the command id's suffix. */
  id: string;
  /** The section's name, in the sidebar, the toolbar and the command palette. */
  label: string;
  /** Where a click goes. */
  route: Route;
  /** Further views that belong to this section (a record of its list). */
  matches?: readonly Route["view"][];
  /** Left out of the sidebar, the shortcuts and the commands (a permission the user lacks). */
  isHidden?: boolean;
};

/** Sections drawn together; a line separates one group from the next. */
type NavGroupBase<Item> = {
  /** Unique among the groups. */
  id: string;
  /** A heading over the group; none by default. */
  label?: string;
  /** The group's sections, in order. */
  items: readonly Item[];
};

/** A command of `@handijitcom/ui`'s `CommandPalette`, as far as this package fills it. */
type NavCommand = {
  /** `nav-<item id>`. */
  id: string;
  /** The section's name. */
  label: string;
  /** The palette group. */
  group: string;
  /** "⌘1"… for the first nine sections. */
  shortcut?: string;
  /** Goes to the section. */
  onSelect: () => void;
};

type NavCommandsOptions<Route extends RouteLike> = {
  /** The palette group of these commands ("Git"). */
  group: string;
  /** Goes to a route: `useNavigation().navigate`. */
  navigate: (route: Route) => void;
  /** How the shortcut's modifier is written (default "⌘"). */
  modifier?: string;
};

/** The groups as drawn: hidden sections left out, a group left empty by them dropped. */
const visibleNavGroups = <
  Route extends RouteLike,
  Item extends NavItemBase<Route>,
>(
  groups: readonly NavGroupBase<Item>[]
): NavGroupBase<Item>[] =>
  groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.isHidden !== true),
    }))
    .filter((group) => group.items.length > 0);

/** Every visible section, in sidebar order. */
const navItemsOf = <Route extends RouteLike, Item extends NavItemBase<Route>>(
  groups: readonly NavGroupBase<Item>[]
): Item[] =>
  visibleNavGroups<Route, Item>(groups).flatMap((group) => group.items);

/** The visible section a route belongs to: its own view or one it `matches`. */
const currentNavItem = <
  Route extends RouteLike,
  Item extends NavItemBase<Route>,
>(
  groups: readonly NavGroupBase<Item>[],
  route: Route
): Item | undefined =>
  navItemsOf<Route, Item>(groups).find(
    (item) =>
      item.route.view === route.view ||
      item.matches?.includes(route.view) === true
  );

/**
 * The shortcut of a section: ⌘1…⌘9 reach the first nine visible sections, so a section the
 * user may not open never takes a number.
 */
const navShortcutOf = <Route extends RouteLike>(
  groups: readonly NavGroupBase<NavItemBase<Route>>[],
  id: string,
  modifier = "⌘"
): string | undefined => {
  const index = navItemsOf(groups).findIndex((item) => item.id === id);
  return index >= 0 && index < 9
    ? `${modifier}${String(index + 1)}`
    : undefined;
};

/** A command per visible section, with its shortcut, for the command palette. */
const navCommands = <Route extends RouteLike>(
  groups: readonly NavGroupBase<NavItemBase<Route>>[],
  { group, navigate, modifier = "⌘" }: NavCommandsOptions<Route>
): NavCommand[] =>
  navItemsOf(groups).map((item, index) => ({
    id: `nav-${item.id}`,
    label: item.label,
    group,
    ...(index < 9 ? { shortcut: `${modifier}${String(index + 1)}` } : {}),
    onSelect: () => navigate(item.route),
  }));

/**
 * The commands a read-only program offers: those that only write are left out while
 * `isReadOnly`, so the palette never leads to main's refusal.
 */
const withoutWriteCommands = <Command extends { id: string }>(
  commands: readonly Command[],
  writeIds: Iterable<string>,
  isReadOnly: boolean
): Command[] => {
  if (!isReadOnly) return [...commands];
  const writes = new Set(writeIds);
  return commands.filter((command) => !writes.has(command.id));
};

export type { NavCommand, NavCommandsOptions, NavGroupBase, NavItemBase };
export {
  currentNavItem,
  navCommands,
  navItemsOf,
  navShortcutOf,
  visibleNavGroups,
  withoutWriteCommands,
};
