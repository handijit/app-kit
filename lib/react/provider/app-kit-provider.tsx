import type { AppKitLabelOverrides, AppKitLabels } from "@handijitcom/app-kit";
import { DEFAULT_LABELS, mergeLabels } from "@handijitcom/app-kit";
import { UiProvider, useUi } from "@handijitcom/ui";
import type { UiLabels } from "@handijitcom/ui";
import { createContext, useContext, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { AcceptQuestionHost } from "../accept/accept-question-host";
import { TabCountsContext } from "../templates/tab-counts";
import type { TabCounts } from "../templates/tab-counts";
import { APP_KIT_UI_LABELS, layerUiLabels } from "./ui-labels";

/** What every component of the kit reads from its provider. */
type AppKit = {
  /** Every word the kit shows. */
  labels: AppKitLabels;
  /** The locale of counts and numbers the components write. */
  locale: string;
  /** Reloads every query on screen: the default "try again" of a list that failed. */
  reloadAll: (() => void) | undefined;
};

type AppKitProviderProps = {
  /** Any label of any section; the rest stay the Turkish defaults. */
  labels?: AppKitLabelOverrides;
  /** The locale of counts and numbers (default `tr-TR`). */
  locale?: string;
  /** Reloads every query on screen (`reloadAll` of `createDataHooks`). */
  reloadAll?: () => void;
  /**
   * Words of `@handijitcom/ui`'s components (1.8). The kit gives ui its Turkish defaults
   * (`APP_KIT_UI_LABELS`) under an outer `UiProvider`'s labels and these; the outer provider's
   * link component is kept.
   */
  uiLabels?: UiLabels;
  /** The program. */
  children: ReactNode;
};

const DEFAULT_APP_KIT: AppKit = {
  labels: DEFAULT_LABELS,
  locale: "tr-TR",
  reloadAll: undefined,
};

const AppKitContext = createContext<AppKit>(DEFAULT_APP_KIT);

/**
 * The program's words and locale for every component of the kit, and ui's Turkish words
 * (`APP_KIT_UI_LABELS`, 1.8). Optional for the kit's own words; a program that draws ui's dialogs
 * (`FormDialog`, `Modal`) wraps itself in it so their buttons are named.
 */
const AppKitProvider = ({
  labels,
  locale = "tr-TR",
  reloadAll,
  uiLabels,
  children,
}: AppKitProviderProps): ReactElement => {
  const outer = useUi();
  const [tabCounts] = useState<TabCounts>(() => new Map());
  const value = useMemo<AppKit>(
    () => ({ labels: mergeLabels(labels), locale, reloadAll }),
    [labels, locale, reloadAll]
  );
  const ui = useMemo(
    () => layerUiLabels(APP_KIT_UI_LABELS, outer.labels, uiLabels),
    [outer.labels, uiLabels]
  );
  return (
    <UiProvider
      linkComponent={outer.linkComponent}
      labels={ui}
      hasOneLineCells
      readOnlyReason={outer.readOnlyReason}
    >
      <AppKitContext.Provider value={value}>
        <TabCountsContext.Provider value={tabCounts}>
          <AcceptQuestionHost words={value.labels.acceptQuestion}>
            {children}
          </AcceptQuestionHost>
        </TabCountsContext.Provider>
      </AppKitContext.Provider>
    </UiProvider>
  );
};

/** The labels, locale and reload of the nearest `AppKitProvider` (the defaults without one). */
const useAppKit = (): AppKit => useContext(AppKitContext);

export type { AppKit, AppKitProviderProps };
export { AppKitContext, AppKitProvider, useAppKit };
