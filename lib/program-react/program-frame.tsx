import { createProgramClient } from "@handijitcom/app-kit";
import type {
  AppKitLabelOverrides,
  ProgramBridge,
  ProgramClient,
  RouteLike,
} from "@handijitcom/app-kit";
import { syncTheme, updateClient } from "@handijitcom/electron/renderer";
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
import { Fragment, useContext, useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import {
  AppKitProvider,
  AppShell,
  askBeforeLosingWork,
  GuidedTourRunner,
  HelpPanel,
  TourOffer,
  NavigationProvider,
  programShortcutConflicts,
  ReadOnlyProvider,
  UnsavedWorkGuard,
  useAppKit,
  useHasUnsavedWork,
  useNavigation,
  useProgramShortcuts,
} from "@handijitcom/app-kit/react";
import type {
  AppShellProps,
  GuidedTour,
  HelpArticle,
  ProgramShortcut,
} from "@handijitcom/app-kit/react";
import { EncryptionGate, EncryptionBanner } from "./encryption/encryption-gate";
import type { BACKUP_TEXTS } from "./backup/backup-texts";
import { ENCRYPTION_TEXTS } from "./encryption/encryption-texts";
import { withOwnTexts } from "./own-texts";
import type { OwnTexts } from "./own-texts";
import {
  ProgramStateProvider,
  RestoreContext,
  useProgramClient,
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
  /** The kit's words the program says its own way (7.2; `AppKitProvider`'s `labels`). */
  labels?: AppKitLabelOverrides;
  /** Draws the current screen. */
  children: (route: Route) => ReactNode;
};

/** The first start's tour offer (4.4): set once it is answered, so it shows once. */
const TOUR_OFFER_SEEN = "tour-offer";

type InnerProps<Route extends RouteLike> = Omit<
  ProgramFrameProps<Route>,
  "initial" | "firstRun" | "labels" | "encryption" | "backupTexts"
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
  const client = useProgramClient();
  if (firstRun === undefined || isSeen === true) return <>{children}</>;
  if (isSeen === null) return null;
  return (
    <>
      {firstRun(() => {
        // The news of this version first, then the first start's own mark: the program opens on
        // the second, when both are kept, so a new installation never shows "Yenilikler".
        void client
          .info()
          .then((info) => client.seen.mark(`whats-new.${info.version}`))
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
  shortcuts = [],
  search,
  help,
  helpScreenOf,
  tours = [],
  offerTour,
  children,
}: InnerProps<Route>): ReactElement => {
  const navigation = useNavigation<Route>();
  const license = useLicense();
  const { screen } = useContext(RestoreContext);
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [tourId, setTourId] = useState<string | null>(null);
  const offer = useSeen(TOUR_OFFER_SEEN);
  const offered = tours.find((tour) => tour.id === (offerTour ?? tours[0]?.id));
  const helpScreen = helpScreenOf?.(navigation.route);
  const { labels } = useAppKit();
  useProgramShortcuts(shortcuts);
  return (
    <ReadOnlyProvider notice={readOnlyNoticeOf(license)}>
      <AppShell<Route>
        brand={{
          name,
          logo: (
            <ProgramLogo glyph={glyph} size={22} label={`${name} logosu`} />
          ),
        }}
        items={items}
        {...(settings === undefined ? {} : { settings })}
        {...(help === undefined ? {} : { onOpenHelp: () => setHelpOpen(true) })}
        {...(search === undefined ? {} : { search })}
        // The license's strip: its last 14 days, or why the program is read-only.
        banner={
          <>
            <LicenseBanner />
            <EncryptionBanner />
          </>
        }
      >
        <Fragment key={screen}>{children(navigation.route)}</Fragment>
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
          topics={help}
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
  // Before anything loads, so the program's first run or test meets it.
  const conflicts = useMemo(
    () => programShortcutConflicts(props.shortcuts ?? []),
    [props.shortcuts]
  );
  if (conflicts.length > 0)
    throw new TypeError(
      `ProgramFrame: shortcuts that clash: ${conflicts.join("; ")}`
    );
  const logo = (
    <ProgramLogo glyph={props.glyph} size={56} label={`${props.name} logosu`} />
  );
  const program = (
    <ProgramStateProvider client={client}>
      <FirstRunGate firstRun={props.firstRun}>
        <NavigationProvider<Route> initial={initial}>
          <Inner<Route> {...props} />
        </NavigationProvider>
      </FirstRunGate>
    </ProgramStateProvider>
  );
  // The page follows main's theme (light, dark or the system's), Ayarlar and the OS alike.
  useEffect(() => syncTheme(), []);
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
