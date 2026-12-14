import type { ProgramBridge, RouteLike } from "@handijitcom/app-kit";
import { syncTheme } from "@handijitcom/electron/renderer";
import { UpdateBanner, UpdateGate } from "@handijitcom/electron/update-ui";
import { ProgramLogo } from "@handijitcom/program-identity/react";
import type { GlyphName } from "@handijitcom/program-identity";
import { readOnlyNoticeOf } from "@handijitcom/subscription";
import {
  SubscriptionActions,
  SubscriptionGate,
  TrialStatus,
  useSubscription,
} from "@handijitcom/subscription/react";
import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { HelpPanel } from "../onboarding/help-panel";
import type { HelpArticle } from "../onboarding/help-search";
import { NavigationProvider, useNavigation } from "../navigation/navigation";
import { AppKitProvider } from "../provider/app-kit-provider";
import { ReadOnlyBanner } from "../read-only/read-only-banner";
import { ReadOnlyProvider } from "../read-only/read-only-provider";
import { AppShell } from "../shell/app-shell";
import type { AppShellProps } from "../shell/app-shell";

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
  /** The optional features turned on (Ayarlar > Özellikler): their items show. */
  enabledFeatures?: readonly string[];
  /** The global search in the top bar. */
  search?: ReactNode;
  /** The help panel's articles (TASARIM section 11); none: no Yardım. */
  help?: readonly HelpArticle<Route>[];
  /** The help topic of a screen: the open screen's articles come first. */
  helpScreenOf?: (route: Route) => string | undefined;
  /** The subscribe screen (Ayarlar > Abonelik): the trial corner's "Abone ol" opens it. */
  subscribeRoute?: Route;
  /** Draws the current screen. */
  children: (route: Route) => ReactNode;
};

type InnerProps<Route extends RouteLike> = Omit<
  ProgramFrameProps<Route>,
  "initial"
>;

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
  const state = useSubscription();
  const [isHelpOpen, setHelpOpen] = useState(false);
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
        {...(enabledFeatures === undefined ? {} : { enabledFeatures })}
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
          <TrialStatus
            {...(subscribeRoute === undefined
              ? {}
              : { onSubscribe: () => navigation.navigate(subscribeRoute) })}
          />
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
  ...props
}: ProgramFrameProps<Route>): ReactElement => {
  // The page follows main's theme (light, dark or the system's), Ayarlar and the OS alike.
  useEffect(() => syncTheme(), []);
  return (
    <AppKitProvider>
      <UpdateGate productName={props.name}>
        <SubscriptionGate>
          <NavigationProvider<Route> initial={initial}>
            <Inner<Route> {...props} />
          </NavigationProvider>
        </SubscriptionGate>
      </UpdateGate>
      <UpdateBanner />
    </AppKitProvider>
  );
};

export type { ProgramFrameProps };
export { ProgramFrame };
