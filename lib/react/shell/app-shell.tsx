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
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MouseEvent, ReactElement, ReactNode } from "react";
import { ChevronLeft, QuestionCircle } from "react-bootstrap-icons";

import { hasOpenDialog } from "../platform/has-open-dialog";
import { isBackKey } from "./back-key";
import { FooterClearanceContext, useFooterRegistry } from "./footer-clearance";
import { ShellBarContext } from "./shell-bar";
import type { BarMode, ShellBarSlots } from "./shell-bar";
import { useAppKit } from "../provider/app-kit-provider";
import { useDrops, useNavigation } from "../navigation/navigation";
import { useOpenTabs } from "../navigation/tabbed-navigation";
import { TabPane } from "./tab-pane";
import { TabStrip } from "./tab-strip";

/** A sidebar section with its icon. */
type ShellNavItem<Route extends RouteLike> = NavItemBase<Route> & {
  /** Drawn before the label (`aria-hidden`). */
  icon?: ReactNode;
  /** Written as `data-tour` on the link, for a product tour (ui's `Tour`) to point at. */
  tourId?: string;
  /** A count at the row's end (the waiting approvals); ui's `AppShellNav` draws it. */
  badge?: number;
};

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
   * The sidebar's work items: one level, no group headings, no limit (4.0): when they do not
   * fit, the list scrolls inside the sidebar while Ayarlar, Yardım and the footer stay pinned.
   * Given, `groups` is not read.
   */
  items?: readonly ShellNavItem<Route>[];
  /**
   * The sidebar's sections, group by group.
   * @deprecated Use `items` (TASARIM §2); 2.0 removes the groups.
   */
  groups?: readonly ShellNavGroup<Route>[];
  /** The Settings entry at the sidebar's foot (1.8); its label is `templates.frame.settings`. */
  settings?: Omit<ShellNavItem<Route>, "label"> & { label?: string };
  /** Opens the help panel (`HelpPanel`): "Yardım" at the sidebar's foot and F1 (1.8). */
  onOpenHelp?: () => void;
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
  /** The sidebar's foot, above the user (a checklist). */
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
   * @deprecated 2.3: the sidebar is always full, as the approved canvas draws it (a 1280px window
   * fits it); there is no collapse toggle. Ignored.
   */
  isSidebarCollapsed?: boolean;
  /** @deprecated 2.3: never called; the sidebar does not collapse. */
  onSidebarCollapsedChange?: (isCollapsed: boolean) => void;
  /** 8.34: the strip at the window's foot, under every screen; the notices stand above it. */
  statusBar?: ReactNode;
  /**
   * The screen: a component that reads its route from `useNavigation`. With `NavigationProvider`'s
   * `tabs` it is drawn once in every open tab, each with that tab's route.
   */
  children: ReactNode;
};

const matches = (event: KeyboardEvent, shortcut: ShellShortcut): boolean =>
  event.key.toLowerCase() === shortcut.key.toLowerCase() &&
  (event.metaKey || event.ctrlKey) === (shortcut.mod === true) &&
  event.shiftKey === (shortcut.shift === true) &&
  event.altKey === (shortcut.alt === true);

/**
 * The sidebar's top row. A name that does not fit its line is never cut (8.3): it is drawn a little
 * smaller on up to two lines, on macOS under the window's buttons with the row's whole width.
 */
const Brand = ({
  name,
  company,
  logo,
  mark,
}: AppShellProps<RouteLike>["brand"]): ReactElement => {
  const rowRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const measure = (): void => {
      const row = rowRef.current;
      const text = nameRef.current;
      if (row === null || text === null) return;
      row.removeAttribute("data-long");
      row.toggleAttribute("data-long", text.scrollWidth > text.clientWidth);
    };
    measure();
    // The name's own font may come after the first paint, and is wider than the one before it.
    void document.fonts?.ready.then(measure);
  }, [name]);
  return (
    <div ref={rowRef} className="hd-app-shell__brand">
      {logo === undefined ? (
        mark !== undefined && (
          <span className="hd-app-shell__mark" aria-hidden="true">
            {mark}
          </span>
        )
      ) : (
        <span className="hd-app-shell__logo" aria-hidden="true">
          {logo}
        </span>
      )}
      <span className="hd-app-shell__names">
        <span ref={nameRef} className="hd-app-shell__name">
          {name}
        </span>
        {company !== undefined && (
          <span className="hd-app-shell__company">{company}</span>
        )}
      </span>
    </div>
  );
};

const DIGIT = /^[1-9]$/;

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
  title,
  search,
  onOpenCommands,
  commandsHotkey,
  commandsTourId,
  actions,
  banner,
  footer,
  user,
  shortcuts = [],
  toasts = {},
  statusBar,
  children,
}: AppShellProps<Route>): ReactElement => {
  const { route, navigate, back, canGoBack } = useNavigation<Route>();
  const drops = useDrops();
  const open = useOpenTabs<Route>();
  const { labels } = useAppKit();
  const groups: readonly ShellNavGroup<Route>[] =
    menu === undefined ? legacyGroups : [{ id: "work", items: menu }];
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
      if (isBackKey(event)) {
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
  /** What a tab is called until its screen has said: its section's name in the menu. */
  const sectionOf = (at: Route): string =>
    currentNavItem<Route, ShellNavItem<Route>>(groups, at)?.label ??
    (settings !== undefined && at.view === settings.route.view
      ? (settings.label ?? words.settings)
      : brand.name);
  const hasFoot =
    footer !== undefined || user !== undefined || programItems.length > 0;
  const screen = (
    <div className="hd-app-shell__content">
      <ShellBarContext.Provider value={bar}>
        <Fragment key={drops}>{children}</Fragment>
      </ShellBarContext.Provider>
    </div>
  );

  return (
    <>
      <UiAppShell
        className="hd-app-shell"
        brand={<Brand {...brand} />}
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
              {footer}
              {user}
            </div>
          ) : undefined
        }
        title={
          <div className="hd-shell-bar" data-mode={barMode}>
            {/*
              6.0 (TASARIM §2): every screen has Back, at the bar's start. It goes to
              the previous entry of the history, like a browser, never to a fixed parent; on the
              first screen of the history it is disabled. Alt+← and ⌘[ do the same.
            */}
            <button
              type="button"
              className="hd-shell-back"
              data-qa-back="history"
              onClick={back}
              disabled={!canGoBack}
              aria-label={labels.page.back}
              title={labels.page.backHint}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
          </div>
        }
        search={
          // 8.34 (the approved canvas): the search stands right after Back, on every page at the same place
          // and as wide; what the page adds comes after it and is cut first.
          <div className="hd-shell-bar__row">
            {search !== undefined && (
              <div className="hd-shell-bar__search">{search}</div>
            )}
            {title !== undefined && barMode === "search" && (
              <h1 className="hd-app-shell__title">{title}</h1>
            )}
            <div
              ref={setBarStart}
              className={
                open === null ? "hd-shell-bar__start" : "hd-shell-bar__place"
              }
            />
          </div>
        }
        actions={
          <div className="hd-app-shell__actions">
            {onOpenCommands !== undefined && (
              <Button
                type="button"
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
            <div
              ref={setBarEnd}
              className={
                open === null ? "hd-shell-bar__end" : "hd-shell-bar__place"
              }
            />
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
        isCollapsible={false}
      >
        <FooterClearanceContext.Provider value={footers.register}>
          {open === null && statusBar === undefined ? (
            <div className="hd-app-shell__screen">
              {banner}
              {screen}
            </div>
          ) : (
            <div className="hd-app-shell__frame">
              {open !== null && (
                <TabStrip
                  tabs={open.tabs.map(({ id, route: at }) => ({
                    id,
                    label: open.titleOf(id) ?? sectionOf(at),
                  }))}
                  shown={open.shown}
                  onShow={open.show}
                  onClose={open.close}
                />
              )}
              <div className="hd-app-shell__screen">
                {banner}
                {open === null
                  ? screen
                  : open.tabs
                      .filter(({ isResting }) => !isResting)
                      .map((tab) => (
                        <TabPane
                          key={`${String(tab.id)}:${String(tab.round)}`}
                          tab={tab}
                          isShown={tab.id === open.shown}
                          bar={bar}
                        >
                          {children}
                        </TabPane>
                      ))}
              </div>
              {statusBar}
            </div>
          )}
        </FooterClearanceContext.Provider>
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

export type { AppShellProps, ShellNavGroup, ShellNavItem, ShellShortcut };
export { AppShell };
