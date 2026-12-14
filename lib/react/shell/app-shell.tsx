import type {
  NavGroupBase,
  NavItemBase,
  RouteLike,
} from "@handijitcom/app-kit";
import {
  currentNavItem,
  formatShortcut,
  navItemsOf,
  platformOf,
  visibleNavGroups,
} from "@handijitcom/app-kit";
import {
  AppShell as UiAppShell,
  AppShellNav,
  Button,
  Kbd,
  ToastHub,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type {
  AppShellNavSection,
  ToastInset,
  ToastPlacement,
} from "@handijitcom/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, ReactElement, ReactNode } from "react";
import { Puzzle, QuestionCircle } from "react-bootstrap-icons";

import { hasOpenDialog } from "../platform/has-open-dialog";
import { FooterClearanceContext, useFooterRegistry } from "./footer-clearance";
import { ShellBarContext } from "./shell-bar";
import type { BarMode, ShellBarSlots } from "./shell-bar";
import { useAppKit } from "../provider/app-kit-provider";
import { useNavigation } from "../navigation/navigation";

/** A sidebar section with its icon. */
type ShellNavItem<Route extends RouteLike> = NavItemBase<Route> & {
  /** Drawn before the label (`aria-hidden`). */
  icon?: ReactNode;
  /** Written as `data-tour` on the link, for a product tour (ui's `Tour`) to point at. */
  tourId?: string;
  /** A count at the row's end (the waiting approvals); ui's `AppShellNav` draws it. */
  badge?: number;
  /**
   * The optional feature this item belongs to (1.8): hidden while the feature is off in
   * Settings › Özellikler (`AppShell`'s `enabledFeatures`).
   */
  feature?: string;
};

/**
 * The work items of the sidebar (1.8, TASARIM §2): at most eight, one level, the first "Bugün",
 * Settings and Help apart at the foot. A ninth item is a type error.
 */
type ShellMenu<Item> =
  | readonly []
  | readonly [Item]
  | readonly [Item, Item]
  | readonly [Item, Item, Item]
  | readonly [Item, Item, Item, Item]
  | readonly [Item, Item, Item, Item, Item]
  | readonly [Item, Item, Item, Item, Item, Item]
  | readonly [Item, Item, Item, Item, Item, Item, Item]
  | readonly [Item, Item, Item, Item, Item, Item, Item, Item];

/** The most work items the sidebar takes (Settings and Help are not counted). */
const SHELL_MENU_LIMIT = 8;

/** A group of sidebar sections. */
type ShellNavGroup<Route extends RouteLike> = NavGroupBase<ShellNavItem<Route>>;

/** A key of the program's own, beside ⌘1–9 and Back. */
type ShellShortcut = {
  /** `KeyboardEvent.key`, compared without case: `"o"`, `"F8"`. */
  key: string;
  /** ⌘ on a Mac, Ctrl elsewhere (either is accepted). */
  mod?: boolean;
  /** Shift held. */
  shift?: boolean;
  /** Alt (Option) held. */
  alt?: boolean;
  /** What the key does. */
  run: () => void;
};

type AppShellProps<Route extends RouteLike> = {
  /** The program's name and logo, in the sidebar's top row (ui's `AppShell` `brand`). */
  brand: {
    /** The program's name; also the toolbar title when no section is current. */
    name: string;
    /** The company the program is set up for, under the name (2.0, the canvas): "Usta Oto Servis". */
    company?: string;
    /**
     * The program's logo before the name, drawn as it is (e.g. program-identity's `ProgramLogo`
     * at 22 px; `aria-hidden`, the name follows). Given, it takes the mark's place.
     */
    logo?: ReactNode;
    /** A small mark before the name on the primary tile (`aria-hidden`), when there is no logo. */
    mark?: ReactNode;
  };
  /**
   * The sidebar's work items (1.8): at most eight (`ShellMenu`), one level, no group headings.
   * Given, `groups` is not read.
   */
  items?: ShellMenu<ShellNavItem<Route>>;
  /**
   * The sidebar's sections, group by group.
   * @deprecated Use `items` (at most eight, TASARIM §2); 2.0 removes the groups.
   */
  groups?: readonly ShellNavGroup<Route>[];
  /** The Settings entry at the sidebar's foot (1.8); its label is `templates.frame.settings`. */
  settings?: Omit<ShellNavItem<Route>, "label"> & { label?: string };
  /** Opens the help panel (`HelpPanel`): "Yardım" at the sidebar's foot and F1 (1.8). */
  onOpenHelp?: () => void;
  /** The optional features turned on (1.8): an item whose `feature` is not here is hidden. */
  enabledFeatures?: readonly string[];
  /** The toolbar title (default: the current section's label, else the program's name). */
  title?: ReactNode;
  /** The search box of the toolbar (`GlobalSearch`). */
  search?: ReactNode;
  /** Opens the command palette; given, the toolbar shows its button. */
  onOpenCommands?: () => void;
  /** The palette's key, shown in its button (default ⇧⌘P on a Mac, Ctrl+Shift+P elsewhere). */
  commandsHotkey?: string;
  /** Written as `data-tour` on the command button. */
  commandsTourId?: string;
  /** Further toolbar buttons, after the command button (an update button). */
  actions?: ReactNode;
  /** A strip between the toolbar and the content (`ReadOnlyBanner`). */
  banner?: ReactNode;
  /**
   * Opens the Add-ons screen (`@handijitcom/subscription`'s, which the program routes to); given,
   * the sidebar's foot shows the "Eklentiler" entry. The screen itself is not the shell's.
   */
  onOpenAddons?: () => void;
  /** The sidebar's foot, above the user (the trial's counters, a checklist). */
  footer?: ReactNode;
  /** The current user, last in the sidebar's foot (a user menu, an account button). */
  user?: ReactNode;
  /** Keys of the program's own. They yield to an open dialog, as ⌘1–9 and Back do. */
  shortcuts?: readonly ShellShortcut[];
  /**
   * Where the notices stand (default bottom end, beside the sidebar); `false` draws none. At the
   * bottom they stand above the screen's footer (`Page`'s `footer`, `useFooterClearance`), so
   * they never cover its buttons; `inset.bottom` is added to that room.
   */
  toasts?: false | { placement?: ToastPlacement; inset?: ToastInset };
  /**
   * The sidebar shows icons only. Given, it is controlled (the program keeps the choice and
   * answers `onSidebarCollapsedChange`); left out, the toggle keeps its own state.
   */
  isSidebarCollapsed?: boolean;
  /** The sidebar was collapsed or expanded: the program keeps the choice for the next start. */
  onSidebarCollapsedChange?: (isCollapsed: boolean) => void;
  /** The screen. */
  children: ReactNode;
};

const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLInputElement &&
    ![
      "checkbox",
      "radio",
      "button",
      "submit",
      "reset",
      "range",
      "color",
    ].includes(target.type)) ||
  (target instanceof HTMLElement && target.isContentEditable);

const matches = (event: KeyboardEvent, shortcut: ShellShortcut): boolean =>
  event.key.toLowerCase() === shortcut.key.toLowerCase() &&
  (event.metaKey || event.ctrlKey) === (shortcut.mod === true) &&
  event.shiftKey === (shortcut.shift === true) &&
  event.altKey === (shortcut.alt === true);

const DIGIT = /^[1-9]$/;

/** The groups with the items of features that are off hidden (1.8). */
const withFeatures = <Route extends RouteLike>(
  groups: readonly ShellNavGroup<Route>[],
  enabled: readonly string[] | undefined
): ShellNavGroup<Route>[] =>
  groups.map((group) => ({
    ...group,
    items: group.items.map((item) =>
      item.feature === undefined ||
      enabled === undefined ||
      enabled.includes(item.feature)
        ? item
        : { ...item, isHidden: true }
    ),
  }));

/** ui's `AppShell` writes the sidebar's current width here (0 below the tablet width). */
const SIDEBAR_WIDTH = "var(--app-sidebar-width, 0px)";

/** Clear of the sidebar and, at the bottom, of the screen's footer (plus the program's inset). */
const toastInset = (
  toasts: { placement?: ToastPlacement; inset?: ToastInset },
  clearance: number
): ToastInset => {
  const inset: ToastInset = {
    inlineStart: SIDEBAR_WIDTH,
    ...toasts.inset,
  };
  if (clearance === 0 || toasts.placement?.startsWith("top") === true)
    return inset;
  const room = `${String(clearance)}px`;
  inset.bottom =
    inset.bottom === undefined ? room : `calc(${inset.bottom} + ${room})`;
  return inset;
};

/**
 * The frame of every screen: `@handijitcom/ui`'s `AppShell` (the sidebar that collapses to icons,
 * the sticky top bar, the skip link, the drawer of a narrow window) driven by the program's
 * routes instead of URLs. This layer adds what a desktop program needs: ⌘1…⌘9 open the first
 * nine sections, Alt+← and ⌘[ go back, the program's own keys (none of them acts behind an open
 * dialog, and Alt+← leaves a text field's word-by-word cursor alone), the command button, the
 * banner strip, and the notices kept clear of the sidebar and of the screen's action bar. In a
 * window without a system title bar the brand row and the title drag the window, with room for
 * macOS's traffic lights (`<html data-platform="mac">`) and Windows' controls.
 */
const AppShell = <Route extends RouteLike>({
  brand,
  items: menu,
  groups: legacyGroups = [],
  settings,
  onOpenHelp,
  enabledFeatures,
  title,
  search,
  onOpenCommands,
  commandsHotkey,
  commandsTourId,
  actions,
  banner,
  onOpenAddons,
  footer,
  user,
  shortcuts = [],
  toasts = {},
  isSidebarCollapsed,
  onSidebarCollapsedChange,
  children,
}: AppShellProps<Route>): ReactElement => {
  const { route, navigate, back } = useNavigation<Route>();
  const { labels } = useAppKit();
  const groups = withFeatures(
    menu === undefined ? legacyGroups : [{ id: "work", items: menu }],
    enabledFeatures
  );
  const visible = visibleNavGroups<Route, ShellNavItem<Route>>(groups);
  const items = navItemsOf<Route, ShellNavItem<Route>>(groups);
  const current = currentNavItem<Route, ShellNavItem<Route>>(groups, route);
  const platform = platformOf(
    typeof navigator === "undefined" ? "" : navigator.userAgent
  );

  // The listener is added once; it reads the latest sections and keys from here.
  const latest = useRef({ items, shortcuts, navigate, back, onOpenHelp });
  useEffect(() => {
    latest.current = { items, shortcuts, navigate, back, onOpenHelp };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || hasOpenDialog()) return;
      const {
        items: sections,
        shortcuts: own,
        navigate: go,
        back: goBack,
        onOpenHelp: openHelp,
      } = latest.current;
      if (event.key === "F1" && openHelp !== undefined) {
        openHelp();
        event.preventDefault();
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.shiftKey && !event.altKey && DIGIT.test(event.key)) {
        const item = sections[Number(event.key) - 1];
        if (item !== undefined) {
          go(item.route);
          event.preventDefault();
        }
        return;
      }
      const isBack =
        (event.altKey &&
          !mod &&
          event.key === "ArrowLeft" &&
          !isEditable(event.target)) ||
        (event.metaKey && !event.altKey && event.key === "[");
      if (isBack) {
        goBack();
        event.preventDefault();
        return;
      }
      const shortcut = own.find((candidate) => matches(event, candidate));
      if (shortcut !== undefined) {
        shortcut.run();
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const footers = useFooterRegistry();
  // 2.0: a page fills the top bar through `ShellBar` (portals into these two places).
  const [barStart, setBarStart] = useState<HTMLElement | null>(null);
  const [barEnd, setBarEnd] = useState<HTMLElement | null>(null);
  const [barMode, setBarMode] = useState<BarMode>("search");
  const bar = useMemo<ShellBarSlots>(
    () => ({ start: barStart, end: barEnd, setMode: setBarMode }),
    [barStart, barEnd]
  );
  const words = labels.templates.frame;
  // No URL: the link names its section and a click moves the program's own stack.
  const link = (
    id: string,
    label: string,
    run: () => void,
    extra: Pick<ShellNavItem<Route>, "icon" | "badge" | "tourId"> & {
      isActive?: boolean;
    } = {}
  ) => ({
    id,
    label,
    href: `#${id}`,
    icon: extra.icon,
    badge: extra.badge,
    isActive: extra.isActive === true,
    linkProps: {
      "data-tour": extra.tourId,
      onClick: (event: MouseEvent) => {
        event.preventDefault();
        run();
      },
      // A middle click would open "#<id>" in a window of its own.
      onAuxClick: (event: MouseEvent) => {
        event.preventDefault();
      },
    },
  });
  const sections: AppShellNavSection[] = visible.map((group) => ({
    id: group.id,
    label: group.label,
    items: group.items.map((item) =>
      link(item.id, item.label, () => navigate(item.route), {
        ...item,
        isActive: item === current,
      })
    ),
  }));
  const isSettingsCurrent =
    settings !== undefined &&
    (route.view === settings.route.view ||
      (settings.matches ?? []).includes(route.view));
  const programItems = [
    ...(settings === undefined
      ? []
      : [
          link(
            settings.id,
            settings.label ?? words.settings,
            () => navigate(settings.route),
            { ...settings, isActive: isSettingsCurrent }
          ),
        ]),
    ...(onOpenHelp === undefined
      ? []
      : [
          link("help", words.help, onOpenHelp, {
            icon: <QuestionCircle aria-hidden="true" />,
          }),
        ]),
  ];
  const hasFoot =
    onOpenAddons !== undefined ||
    footer !== undefined ||
    user !== undefined ||
    programItems.length > 0;

  return (
    <>
      <UiAppShell
        className="hd-app-shell"
        brand={
          <div className="hd-app-shell__brand">
            {brand.logo === undefined ? (
              brand.mark !== undefined && (
                <span className="hd-app-shell__mark" aria-hidden="true">
                  {brand.mark}
                </span>
              )
            ) : (
              <span className="hd-app-shell__logo" aria-hidden="true">
                {brand.logo}
              </span>
            )}
            <span className="hd-app-shell__names">
              <span className="hd-app-shell__name">{brand.name}</span>
              {brand.company !== undefined && (
                <span className="hd-app-shell__company">{brand.company}</span>
              )}
            </span>
          </div>
        }
        navigation={
          <AppShellNav label={labels.shell.navigation} sections={sections} />
        }
        sidebarFooter={
          hasFoot ? (
            <div className="hd-app-shell__foot">
              {programItems.length > 0 && (
                <AppShellNav
                  label={words.program}
                  sections={[{ id: "program", items: programItems }]}
                />
              )}
              {onOpenAddons !== undefined && (
                <Button
                  variant={UIVariant.GHOST}
                  size={UISize.SMALL}
                  startIcon={<Puzzle aria-hidden="true" />}
                  onClick={onOpenAddons}
                >
                  {labels.shell.addons}
                </Button>
              )}
              {footer}
              {user}
            </div>
          ) : undefined
        }
        title={
          // 2.0 (the approved canvas): the bar's start is the page's (`ShellBar`): its title or the
          // crumb back to its list; else the program's own title, else only the search.
          <div className="hd-shell-bar" data-mode={barMode}>
            {title !== undefined && barMode === "search" && (
              <h1 className="hd-app-shell__title">{title}</h1>
            )}
            <div ref={setBarStart} className="hd-shell-bar__start" />
          </div>
        }
        search={barMode === "title" ? undefined : search}
        actions={
          <div className="hd-app-shell__actions">
            {onOpenCommands !== undefined && (
              <Button
                variant={UIVariant.SECONDARY}
                size={UISize.SMALL}
                onClick={onOpenCommands}
                data-tour={commandsTourId}
                endIcon={
                  <Kbd
                    aria-hidden="true"
                    keys={[
                      commandsHotkey ?? formatShortcut("Mod+Shift+P", platform),
                    ]}
                  />
                }
              >
                {labels.shell.commands}
              </Button>
            )}
            {actions}
            <div ref={setBarEnd} className="hd-shell-bar__end" />
          </div>
        }
        labels={{
          skipToContent: labels.shell.skipToContent,
          navigation: labels.shell.navigation,
          openNavigation: labels.shell.openNavigation,
          collapse: labels.shell.collapse,
          expand: labels.shell.expand,
          badge: labels.shell.badge,
        }}
        isCollapsed={isSidebarCollapsed}
        onCollapsedChange={onSidebarCollapsedChange}
      >
        <div className="hd-app-shell__screen">
          {banner}
          <div className="hd-app-shell__content">
            <FooterClearanceContext.Provider value={footers.register}>
              <ShellBarContext.Provider value={bar}>
                {children}
              </ShellBarContext.Provider>
            </FooterClearanceContext.Provider>
          </div>
        </div>
      </UiAppShell>
      {toasts !== false && (
        // ui places the stack itself: at the end, clear of the sidebar, at every width.
        <ToastHub
          placement={toasts.placement ?? "bottom-end"}
          inset={toastInset(toasts, footers.clearance)}
        />
      )}
    </>
  );
};

export type {
  AppShellProps,
  ShellMenu,
  ShellNavGroup,
  ShellNavItem,
  ShellShortcut,
};
export { AppShell, SHELL_MENU_LIMIT };
