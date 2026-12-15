import { createProgramClient } from "@handijitcom/app-kit";
import type { ProgramBridge, RouteLike } from "@handijitcom/app-kit";
import { syncTheme } from "@handijitcom/electron/renderer";
import { UpdateBanner, UpdateGate } from "@handijitcom/electron/update-ui";
import { ProgramLogo } from "@handijitcom/program-identity/react";
import type { GlyphName } from "@handijitcom/program-identity";
import { readOnlyNoticeOf } from "@handijitcom/subscription";
import {
  SubscriptionActions,
  SubscriptionGate,
  subscriptionClient,
  TrialStatus,
  useSubscription,
} from "@handijitcom/subscription/react";
import { useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import {
  AppKitProvider,
  AppShell,
  HelpPanel,
  NavigationProvider,
  ReadOnlyBanner,
  ReadOnlyProvider,
  SettingsTargetProvider,
  TrialNotice,
  useSettingsTarget,
  useNavigation,
} from "@handijitcom/app-kit/react";
import type { AppShellProps, HelpArticle } from "@handijitcom/app-kit/react";
import {
  ProgramStateProvider,
  useFeatures,
  useProgramClient,
  useSeen,
} from "./program-context";
import { SUBSCRIPTION_SECTION } from "./subscription-settings";

/** What a program shows in its frame: its identity, its menu, its help and its screens. */
type ProgramFrameProps<Route extends RouteLike> = {
  /** The name people see (D28). */
  name: string;
  /** The logo's pictogram (D35, program-identity). */
  glyph: GlyphName;
  /** The page's `window.desktop` (the program's, the session's, the updater's channels). */
  bridge: ProgramBridge;
  /** The first screen (Bugün). */
  initial: Route;
  /** The sidebar's work items, at most eight (TASARIM section 2). */
  items: AppShellProps<Route>["items"];
  /** The Ayarlar item. */
  settings?: AppShellProps<Route>["settings"];
  /**
   * The optional features on before any was switched: only while main answers none (a program
   * on app-kit before 2.4.3).
   * @deprecated Give them to `startProgram({ defaultFeatures })`: main keeps the one list, so a
   * switch on a fresh install keeps the others on. Main's answer wins over this.
   */
  defaultFeatures?: readonly string[];
  /**
   * The features on, fixed by the program.
   * @deprecated The switches are main's (`useFeatures`, `defaultFeatures`); given, this wins.
   */
  enabledFeatures?: readonly string[];
  /** The global search in the top bar. */
  search?: ReactNode;
  /** The help panel's articles (TASARIM section 11); none: no Yardım. */
  help?: readonly HelpArticle<Route>[];
  /** The help topic of a screen: the open screen's articles come first. */
  helpScreenOf?: (route: Route) => string | undefined;
  /**
   * Where the trial's "Abone ol" goes. Default (3.1): the settings screen (`settings`), opened at
   * its "Abonelik" section (`SUBSCRIPTION_SECTION`, `SubscriptionSettings`).
   */
  subscribeRoute?: Route;
  /**
   * The first start (3.1.1): drawn instead of the program until it is done or skipped, once per
   * installation (the mark `FIRST_RUN_SEEN`, kept by main). `done` marks it, and the news of this
   * version as read (a new installation has nothing new to tell).
   */
  firstRun?: (done: () => void) => ReactNode;
  /** Draws the current screen. */
  children: (route: Route) => ReactNode;
};

const DAY_MS = 86_400_000;

type InnerProps<Route extends RouteLike> = Omit<
  ProgramFrameProps<Route>,
  "initial" | "defaultFeatures" | "firstRun"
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

const Inner = <Route extends RouteLike>({
  name,
  glyph,
  bridge,
  items,
  settings,
  enabledFeatures,
  search,
  help,
  helpScreenOf,
  subscribeRoute,
  children,
}: InnerProps<Route>): ReactElement => {
  const navigation = useNavigation<Route>();
  const features = useFeatures();
  const state = useSubscription();
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [now] = useState(Date.now);
  // "Abone ol": the program's own screen, else Ayarlar opened at Abonelik (3.1).
  const target = useSettingsTarget();
  const subscribe =
    subscribeRoute !== undefined
      ? (): void => navigation.navigate(subscribeRoute)
      : settings !== undefined
        ? (): void => {
            target?.request(SUBSCRIPTION_SECTION);
            navigation.navigate(settings.route);
          }
        : null;
  const helpScreen = helpScreenOf?.(navigation.route);
  return (
    <ReadOnlyProvider notice={readOnlyNoticeOf(state)}>
      <AppShell<Route>
        brand={{
          name,
          logo: (
            <ProgramLogo glyph={glyph} size={22} label={`${name} logosu`} />
          ),
        }}
        items={items}
        {...(settings === undefined ? {} : { settings })}
        enabledFeatures={enabledFeatures ?? features.enabled}
        {...(help === undefined ? {} : { onOpenHelp: () => setHelpOpen(true) })}
        {...(search === undefined ? {} : { search })}
        banner={
          <ReadOnlyBanner
            actions={
              <SubscriptionActions
                onSignIn={() => void bridge.invoke("auth:sign-in")}
              />
            }
          />
        }
        footer={
          // The canvas's trial box with its subscribe screen, also while a purchase is awaited
          // ("Ödeme bekleniyor.", "Vazgeç"); no subscribe screen to open keeps the
          // subscription's own corner (its plans).
          state?.status === "trial" && subscribe !== null ? (
            <TrialNotice
              daysLeft={Math.max(
                0,
                Math.floor((state.trialEndsAt - now) / DAY_MS)
              )}
              onSubscribe={subscribe}
              {...(state.purchase === null
                ? {}
                : {
                    pending: {
                      onCancel: () =>
                        void subscriptionClient
                          .cancelPurchase()
                          .catch(() => undefined),
                    },
                  })}
            />
          ) : (
            <TrialStatus />
          )
        }
      >
        {children(navigation.route)}
      </AppShell>
      {help === undefined ? null : (
        <HelpPanel<Route>
          isOpen={isHelpOpen}
          onClose={() => setHelpOpen(false)}
          topics={help}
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
 * A Han Dijit desktop program's frame, the same in every program (STANDART_PLANI S4): the update
 * gate and banner, the subscription's gate, the read-only strip with the ways on, the shell with
 * the program's logo (D35), its menu, the trial's corner and Yardım (F1, the help panel), and the
 * current screen. A program writes only its screens.
 */
const ProgramFrame = <Route extends RouteLike>({
  initial,
  defaultFeatures = [],
  ...props
}: ProgramFrameProps<Route>): ReactElement => {
  const client = useMemo(
    () => createProgramClient(props.bridge),
    [props.bridge]
  );
  // The page follows main's theme (light, dark or the system's), Ayarlar and the OS alike.
  useEffect(() => syncTheme(), []);
  return (
    <AppKitProvider>
      <UpdateGate productName={props.name}>
        <SubscriptionGate>
          <ProgramStateProvider
            client={client}
            defaultFeatures={defaultFeatures}
          >
            <FirstRunGate firstRun={props.firstRun}>
              <NavigationProvider<Route> initial={initial}>
                <SettingsTargetProvider>
                  <Inner<Route> {...props} />
                </SettingsTargetProvider>
              </NavigationProvider>
            </FirstRunGate>
          </ProgramStateProvider>
        </SubscriptionGate>
      </UpdateGate>
      <UpdateBanner />
    </AppKitProvider>
  );
};

export type { ProgramFrameProps };
export { FIRST_RUN_SEEN, ProgramFrame };
