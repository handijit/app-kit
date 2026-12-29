import {
  createProgramClient,
  findShortcutConflicts,
} from "@handijitcom/app-kit";
import type {
  AppKitLabelOverrides,
  ProgramBridge,
  ProgramClient,
  RouteLike,
} from "@handijitcom/app-kit";
import { log, syncTheme, updateClient } from "@handijitcom/electron/renderer";
import type { UpdateClient } from "@handijitcom/electron/renderer";
import { UpdateBanner, UpdateGate } from "@handijitcom/electron/update-ui";
import { ProgramLogo } from "@handijitcom/program-identity/react";
import type { GlyphName } from "@handijitcom/program-identity";
import { readOnlyNoticeOf } from "@handijitcom/license";
import {
  LicenseBanner,
  LicenseGate,
  useLicense,
} from "@handijitcom/license/react";
import { toast, ToastHub } from "@handijitcom/ui";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import {
  AppKitProvider,
  AppShell,
  askBeforeLosingWork,
  GuidedTourRunner,
  HelpPanel,
  TourOffer,
  NavigationProvider,
  OwnSettingsSectionsContext,
  pressNewRecord,
  programShortcutConflicts,
  ReadOnlyProvider,
  ScreenErrorBoundary,
  UnsavedWorkGuard,
  useAppKit,
  useHasUnsavedWork,
  useHasUnsavedWorkHere,
  useNavigation,
  useProgramShortcuts,
  useRefusedRoutes,
  WindowBack,
} from "@handijitcom/app-kit/react";
import type {
  AppShellProps,
  GuidedTour,
  HelpArticle,
  ProgramShortcut,
  TabsOptions,
} from "@handijitcom/app-kit/react";
import { EncryptionGate, EncryptionBanner } from "./encryption/encryption-gate";
import type { BACKUP_TEXTS } from "./backup/backup-texts";
import { ENCRYPTION_TEXTS } from "./encryption/encryption-texts";
import { PrintoutProvider } from "./engine/printouts";
import { StatusBar } from "./status-bar";
import type { ProgramBar } from "./status-bar";
import { TextSizeSettings } from "./settings/text-size-settings";
import { ThemeSettings } from "./settings/theme-settings";
import { withOwnTexts } from "./own-texts";
import type { OwnTexts } from "./own-texts";
import {
  ProgramStateProvider,
  RestoreContext,
  useProgramState,
  useSeen,
} from "./program-context";

/** What a program shows in its frame: its identity, its menu, its help and its screens. */
type ProgramFrameProps<Route extends RouteLike> = {
  /** The name people see. */
  name: string;
  /** The logo's pictogram (program-identity). */
  glyph: GlyphName;
  /** The page's `window.desktop` (the program's, the updater's and the license's channels). */
  bridge: ProgramBridge;
  /** The first screen (Bugün). */
  initial: Route;
  /** The sidebar's work items; many scroll inside the sidebar (TASARIM section 2). */
  items: NonNullable<AppShellProps<Route>["items"]>;
  /** The Ayarlar item. */
  settings?: AppShellProps<Route>["settings"];
  /**
   * The program's own keys, on every screen ("F9": Yeni satış): they work in a text field when they
   * are a function key or have Ctrl, ⌘ or Alt, never behind an open dialog, and Yardım lists them. One
   * that takes a key of the shell or of the system, or two on one key, is a `TypeError`
   * (`programShortcutConflicts`).
   */
  shortcuts?: readonly ProgramShortcut[];
  /**
   * 8.19: Ctrl+N presses the open screen's own "Yeni …" button: a template's main action whose label
   * begins with "Yeni" or is marked `isNew`, a `RecordListSettings`' button, a `WriteButton isNew`. A
   * screen without one says so; behind an open window the key does nothing. Default: on, unless
   * `shortcuts` has a Ctrl+N of the program's own; `false` leaves the key alone.
   */
  newRecordKey?: boolean;
  /**
   * The screens that are a form from the start (`new-receipt`), whose buttons are `WriteButton`s.
   * While the program is read-only no way opens one: a key, a help article's link, a notice's
   * button or a search hit says why, in the greyed button's words, and the open screen stays. One
   * already open stays, to be read; a guided tour shows it. Keep it stable (a module function).
   */
  isWriteRoute?: (route: Route) => boolean;
  /** The global search in the top bar. */
  search?: ReactNode;
  /** The help panel's articles (TASARIM section 11); none: no Yardım. */
  help?: readonly HelpArticle<Route>[];
  /** The help topic of a screen: the open screen's articles come first. */
  helpScreenOf?: (route: Route) => string | undefined;
  /**
   * The first start (3.1.1): drawn instead of the program until it is done or skipped, once per
   * installation (the mark `FIRST_RUN_SEEN`, kept by main). `done` marks it, and the news of this
   * version as read (a new installation has nothing new to tell).
   */
  firstRun?: (done: () => void) => ReactNode;
  /**
   * 4.4 (TASARIM §11 "Rehber turları"): the guided tours Yardım lists (the general one first,
   * then one per main task); each step may open its own screen.
   */
  tours?: readonly GuidedTour<Route>[];
  /** The tour the first start offers, once (`TOUR_OFFER_SEEN`); default the first of `tours`. */
  offerTour?: string;
  /**
   * The program's data is encrypted (7.5, with `startProgram`'s `encryption`): the recovery code of
   * the first start, another computer's code and a file that does not open are drawn in front of the
   * program, and Ayarlar > Yedekleme speaks of the code. `texts`: its own words.
   */
  encryption?: { readonly texts?: OwnTexts<typeof ENCRYPTION_TEXTS> };
  /**
   * 7.6: the program's own words for its backups, a restore and data that does not open; every
   * program has those screens. Keep it stable (a module constant).
   */
  backupTexts?: OwnTexts<typeof BACKUP_TEXTS>;
  /**
   * 8.14: the screens of the program's further windows (main's `openWindow`), by path: `{ "/mutfak":
   * { view: "kitchen" } }`. Such a window draws that screen without the menu, the top bar, the first
   * start, the tours, the recovery code and the updater, which are the program's own window's; the
   * license, the theme and the records are the same. Keep it stable (a module constant).
   */
  windows?: Readonly<Record<string, Route>>;
  /** The kit's words the program says its own way (7.2; `AppKitProvider`'s `labels`). */
  labels?: AppKitLabelOverrides;
  /** Draws the current screen. */
  children: (route: Route) => ReactNode;
  /**
   * 8.34: every screen opens in a tab of its own that stays as it was left; Back returns to the one looked at
   * before, and closing one with something typed in it asks. `true`, or what makes two routes one tab
   * (`identity`, default the view and the route's `id`). Read once.
   */
  tabs?: true | Omit<TabsOptions<Route>, "isForm">;
  /** 8.34: the strip of figures under every screen. */
  bar?: ProgramBar<Route>;
};

/** What every program's Ayarlar has beside the engine's sections. */
const OWN_SETTINGS = Object.freeze([
  {
    id: "display" as const,
    content: (
      <>
        <ThemeSettings />
        <TextSizeSettings />
      </>
    ),
  },
]);

/** What Yardım says of the sections every program has. */
const OWN_HELP: readonly HelpArticle<never>[] = Object.freeze([
  {
    id: "program.theme",
    title: "Koyu ekran (tema)",
    summary: "Ekranı koyu ya da açık yapın.",
    body: (
      <p>
        Ayarlar&apos;ı açın, Görünüm bölümünde Tema satırından Açık, Koyu ya da
        Sistem&apos;i seçin. Seçiminiz hemen uygulanır. Sistem, bilgisayarınızın
        ayarına uyar. Yazdırdığınız belgeler değişmez.
      </p>
    ),
    keywords: ["tema", "koyu", "açık", "karanlık", "siyah", "gece modu"],
  },
]);

const NO_SHORTCUTS: readonly ProgramShortcut[] = Object.freeze([]);

/** The first start's tour offer (4.4): set once it is answered, so it shows once. */
const TOUR_OFFER_SEEN = "tour-offer";

/** Ctrl+N, as the program's other keys are kept and listed. */
const NEW_RECORD_KEY = Object.freeze({
  id: "program.new-record",
  shortcut: "Mod+N",
  label: "Açık ekranda yeni kayıt",
  group: "Program",
});
const NO_NEW_RECORD = "Bu ekranda yeni kayıt yok";

/** Whether the frame takes Ctrl+N: as it is told, else when the program has no such key itself. */
const takesNewRecordKey = ({
  newRecordKey,
  shortcuts = NO_SHORTCUTS,
}: Pick<ProgramFrameProps<RouteLike>, "newRecordKey" | "shortcuts">): boolean =>
  newRecordKey ??
  !(["windows", "mac"] as const).some((platform) =>
    findShortcutConflicts([NEW_RECORD_KEY, ...shortcuts], platform).some(
      ({ ids }) => ids.includes(NEW_RECORD_KEY.id)
    )
  );

type Say = (text: string | null) => void;

/** Says why a key or a link did nothing; asked again and again, it says it once. */
const createSay = (): Say => {
  let notice: number | undefined;
  return (text) => {
    if (notice !== undefined) toast.dismiss(notice);
    notice = text === null ? undefined : toast.info(text);
  };
};

/** The program's keys, a writing one locked by `lockedText`: why nothing is written now, or null. */
const lockWrites = (
  shortcuts: readonly ProgramShortcut[],
  lockedText: string | null,
  say: Say
): readonly ProgramShortcut[] =>
  lockedText === null
    ? shortcuts
    : shortcuts.map((shortcut) =>
        shortcut.writes === true
          ? { ...shortcut, run: () => say(lockedText) }
          : shortcut
      );

/** Ctrl+N of the frame: it presses the open screen's own button, or says why it does not. */
const newRecordShortcut = (
  lockedText: string | null,
  say: Say
): ProgramShortcut => ({
  ...NEW_RECORD_KEY,
  run: () => {
    const outcome = pressNewRecord();
    if (outcome === "pressed") say(null);
    else say(outcome === "none" ? NO_NEW_RECORD : lockedText);
  },
});

/** Keeps the forms closed while the program is read-only; `isOff`: a tour is showing one. */
const useLockedForms = <Route extends RouteLike>(
  isWriteRoute: ((route: Route) => boolean) | undefined,
  lockedText: string | null,
  say: Say,
  isOff = false
): void => {
  useRefusedRoutes<Route>(
    useCallback(
      (route) => {
        if (isOff || lockedText === null || isWriteRoute?.(route) !== true)
          return false;
        say(lockedText);
        return true;
      },
      [isOff, isWriteRoute, lockedText, say]
    )
  );
};

type InnerProps<Route extends RouteLike> = Omit<
  ProgramFrameProps<Route>,
  | "initial"
  | "firstRun"
  | "labels"
  | "encryption"
  | "backupTexts"
  | "windows"
  | "tabs"
>;

/** The first start's mark (3.1.1): set when it is done or skipped, so it shows once. */
const FIRST_RUN_SEEN = "first-run";

/**
 * The first start until its mark is set, then the program. Nothing while the marks load: the
 * program never flashes before its first start.
 */
const FirstRunGate = ({
  firstRun,
  children,
}: {
  firstRun: ((done: () => void) => ReactNode) | undefined;
  children: ReactNode;
}): ReactElement | null => {
  const { isSeen, markSeen } = useSeen(FIRST_RUN_SEEN);
  const { client, markSeen: markKey } = useProgramState();
  if (firstRun === undefined || isSeen === true) return <>{children}</>;
  if (isSeen === null) return null;
  return (
    <>
      {firstRun(() => {
        // The news of this version first, then the first start's own mark: the program opens on
        // the second, when both are kept, so a new installation never shows "Yenilikler".
        void client
          .info()
          .then((info) => markKey(`whats-new.${info.version}`))
          .catch(() => undefined)
          .then(() => markSeen());
      })}
    </>
  );
};

/** The updater of the notice: installing restarts the program, so unsaved work is asked about first. */
const createAskingUpdater = (): UpdateClient => ({
  ...updateClient,
  install: () =>
    new Promise((resolve, reject) => {
      askBeforeLosingWork(
        () => void updateClient.install().then(resolve, reject),
        () => resolve(updateClient.getState() as never)
      );
    }),
});

/** Tells main of unsaved work, so that it asks before the window or the program closes (8.1). */
const UnsavedWorkReport = ({ client }: { client: ProgramClient }): null => {
  const isUnsaved = useHasUnsavedWork();
  useEffect(() => {
    // Without an answer the program closes as it did, unasked.
    void client.reportUnsaved(isUnsaved).catch(() => undefined);
  }, [client, isUnsaved]);
  return null;
};

const Inner = <Route extends RouteLike>({
  name,
  glyph,
  items,
  settings,
  shortcuts: ownShortcuts = NO_SHORTCUTS,
  newRecordKey,
  isWriteRoute,
  search,
  help,
  helpScreenOf,
  tours = [],
  offerTour,
  bridge,
  bar,
  children,
}: InnerProps<Route>): ReactElement => {
  const navigation = useNavigation<Route>();
  const license = useLicense();
  const { client } = useProgramState();
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [tourId, setTourId] = useState<string | null>(null);
  const offer = useSeen(TOUR_OFFER_SEEN);
  const offered = tours.find((tour) => tour.id === (offerTour ?? tours[0]?.id));
  const helpScreen = helpScreenOf?.(navigation.route);
  const { labels } = useAppKit();
  const readOnly = readOnlyNoticeOf(license);
  const lockedText = readOnly?.tooltip ?? null;
  const [say] = useState(createSay);
  const shortcuts = useMemo(
    () => [
      ...(takesNewRecordKey({ newRecordKey, shortcuts: ownShortcuts })
        ? [newRecordShortcut(lockedText, say)]
        : []),
      ...lockWrites(ownShortcuts, lockedText, say),
    ],
    [lockedText, newRecordKey, ownShortcuts, say]
  );
  useLockedForms(isWriteRoute, lockedText, say, tourId !== null);
  useProgramShortcuts(shortcuts);
  return (
    <ReadOnlyProvider notice={readOnly}>
      <PrintoutProvider>
        <AppShell<Route>
          brand={{
            name,
            logo: (
              <ProgramLogo glyph={glyph} size={22} label={`${name} logosu`} />
            ),
          }}
          items={items}
          {...(settings === undefined ? {} : { settings })}
          {...(help === undefined
            ? {}
            : { onOpenHelp: () => setHelpOpen(true) })}
          {...(search === undefined ? {} : { search })}
          // The license's strip: its last 14 days, or why the program is read-only.
          banner={
            <>
              <LicenseBanner />
              <EncryptionBanner />
            </>
          }
          {...(bar === undefined
            ? {}
            : {
                statusBar: (
                  <StatusBar<Route>
                    bar={bar}
                    run={client.run}
                    listen={bridge.on}
                  />
                ),
              })}
        >
          <OwnSettingsSectionsContext.Provider value={OWN_SETTINGS}>
            <CurrentScreen<Route> draw={children} />
          </OwnSettingsSectionsContext.Provider>
        </AppShell>
        <GuidedTourRunner<Route>
          tour={tours.find((tour) => tour.id === tourId) ?? null}
          onNavigate={(route) => navigation.navigate(route)}
          onClose={() => setTourId(null)}
        />
        {offered !== undefined && (
          <TourOffer
            isOpen={offer.isSeen === false && tourId === null}
            onStart={() => {
              void offer.markSeen();
              setTourId(offered.id);
            }}
            onLater={() => void offer.markSeen()}
          />
        )}
        {help === undefined ? null : (
          <HelpPanel<Route>
            isOpen={isHelpOpen}
            onClose={() => setHelpOpen(false)}
            topics={[...help, ...OWN_HELP]}
            tours={tours}
            shortcuts={shortcuts.map((shortcut) => ({
              group: labels.templates.help.shortcuts,
              ...shortcut,
            }))}
            onStartTour={(id) => {
              setHelpOpen(false);
              setTourId(id);
            }}
            {...(helpScreen === undefined ? {} : { screen: helpScreen })}
            onNavigate={(route) => {
              setHelpOpen(false);
              navigation.navigate(route);
            }}
          />
        )}
      </PrintoutProvider>
    </ReadOnlyProvider>
  );
};

/** The path of a further window: main opens the program's own at "/". */
const WINDOW_PATH = /^\/[a-z0-9][a-z0-9-]*$/;

/** The screen of the further window this page is; null in the program's own. */
const windowRouteOf = <Route extends RouteLike>(
  windows: Readonly<Record<string, Route>> = {}
): Route | null => {
  const path = window.location.pathname;
  if (!WINDOW_PATH.test(path)) return null;
  if (!Object.hasOwn(windows, path))
    throw new TypeError(
      `ProgramFrame: no screen in \`windows\` for the window ${path}`
    );
  return windows[path] as Route;
};

/** A screen that could not be drawn goes to the main log, with where it broke. */
const logScreenError = (error: Error, componentStack: string): void => {
  log.error(`Screen error: ${error.message}`, {
    stack: error.stack,
    componentStack,
  });
};

/** Runs the program's `children` inside the boundary: an error thrown by the call itself is caught too. */
const Screen = <Route extends RouteLike>({
  route,
  draw,
}: {
  route: Route;
  draw: (route: Route) => ReactNode;
}): ReactNode => draw(route);

/** The screen of the route around it: the program's, or that of the open tab it is drawn in. */
const CurrentScreen = <Route extends RouteLike>({
  draw,
}: {
  draw: (route: Route) => ReactNode;
}): ReactElement => {
  const { route } = useNavigation<Route>();
  const { screen } = useContext(RestoreContext);
  const hasTyped = useHasUnsavedWorkHere();
  const [drawn, setDrawn] = useState({ screen, key: screen });
  // What is being typed stays: that screen only reads again.
  if (drawn.screen !== screen)
    setDrawn({ screen, key: hasTyped() ? drawn.key : screen });
  return (
    <ScreenErrorBoundary
      key={drawn.key}
      resetKey={route}
      onError={logScreenError}
    >
      <Screen route={route} draw={draw} />
    </ScreenErrorBoundary>
  );
};

/** A further window's screen (8.14): read-only with the license, as the program's own is. */
const WindowScreen = <Route extends RouteLike>({
  isWriteRoute,
  children,
}: Pick<
  ProgramFrameProps<Route>,
  "children" | "isWriteRoute"
>): ReactElement => {
  const { route } = useNavigation<Route>();
  const readOnly = readOnlyNoticeOf(useLicense());
  const [say] = useState(createSay);
  useLockedForms(isWriteRoute, readOnly?.tooltip ?? null, say);
  return (
    <ReadOnlyProvider notice={readOnly}>
      <main className="hd-program-window">
        <LicenseBanner />
        <WindowBack />
        <div className="hd-app-shell__content">
          <ScreenErrorBoundary resetKey={route} onError={logScreenError}>
            <Screen route={route} draw={children} />
          </ScreenErrorBoundary>
        </div>
      </main>
      <ToastHub placement="bottom-end" />
    </ReadOnlyProvider>
  );
};

/**
 * A Han Dijit desktop program's frame, the same in every program (AGENT_GUIDE §6): the update
 * gate and banner, the license's gate (the activation on a computer without a license), the
 * license's strip and the read-only mode of every write button, the shell with the program's
 * logo (program-identity), its menu and Yardım (F1, the help panel), and the current screen. A program writes
 * only its screens.
 */
const ProgramFrame = <Route extends RouteLike>({
  initial,
  labels,
  encryption,
  backupTexts,
  windows,
  tabs,
  ...props
}: ProgramFrameProps<Route>): ReactElement => {
  const client = useMemo(
    () => createProgramClient(props.bridge),
    [props.bridge]
  );
  const texts = useMemo(
    () =>
      withOwnTexts(ENCRYPTION_TEXTS, { ...backupTexts, ...encryption?.texts }),
    [backupTexts, encryption?.texts]
  );
  const updater = useMemo(() => createAskingUpdater(), []);
  const { newRecordKey, shortcuts = NO_SHORTCUTS } = props;
  // Before anything loads, so the program's first run or test meets it.
  const conflicts = useMemo(
    () =>
      programShortcutConflicts([
        ...(takesNewRecordKey({ newRecordKey, shortcuts })
          ? [NEW_RECORD_KEY]
          : []),
        ...shortcuts,
      ]),
    [newRecordKey, shortcuts]
  );
  if (conflicts.length > 0)
    throw new TypeError(
      `ProgramFrame: shortcuts that clash: ${conflicts.join("; ")}`
    );
  const logo = (
    <ProgramLogo glyph={props.glyph} size={56} label={`${props.name} logosu`} />
  );
  const [windowRoute] = useState(() => windowRouteOf(windows));
  // The page follows main's theme (light, dark or the system's), Ayarlar and the OS alike.
  useEffect(() => syncTheme(), []);
  const listen = props.bridge.on;
  if (windowRoute !== null)
    return (
      <AppKitProvider {...(labels === undefined ? {} : { labels })}>
        <ProgramStateProvider client={client} listen={listen}>
          <NavigationProvider<Route> initial={windowRoute}>
            <WindowScreen<Route>
              {...(props.isWriteRoute === undefined
                ? {}
                : { isWriteRoute: props.isWriteRoute })}
            >
              {props.children}
            </WindowScreen>
          </NavigationProvider>
        </ProgramStateProvider>
        <UnsavedWorkGuard />
        <UnsavedWorkReport client={client} />
      </AppKitProvider>
    );
  const program = (
    <ProgramStateProvider client={client} listen={listen}>
      <FirstRunGate firstRun={props.firstRun}>
        <NavigationProvider<Route>
          initial={initial}
          tabs={
            tabs === undefined
              ? undefined
              : { ...(tabs === true ? {} : tabs), isForm: props.isWriteRoute }
          }
        >
          <Inner<Route> {...props} />
        </NavigationProvider>
      </FirstRunGate>
    </ProgramStateProvider>
  );
  return (
    <AppKitProvider {...(labels === undefined ? {} : { labels })}>
      <UpdateGate productName={props.name}>
        <LicenseGate programName={props.name} logo={logo}>
          <EncryptionGate
            client={client}
            programName={props.name}
            logo={logo}
            texts={texts}
            isEncrypted={encryption !== undefined}
          >
            {program}
          </EncryptionGate>
        </LicenseGate>
      </UpdateGate>
      <UpdateBanner client={updater} />
      <UnsavedWorkGuard />
      <UnsavedWorkReport client={client} />
    </AppKitProvider>
  );
};

export type { ProgramFrameProps };
export { FIRST_RUN_SEEN, ProgramFrame, TOUR_OFFER_SEEN };
