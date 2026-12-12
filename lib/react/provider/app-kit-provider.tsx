import type { AppKitLabelOverrides, AppKitLabels } from "@handijitcom/app-kit";
import { DEFAULT_LABELS, mergeLabels } from "@handijitcom/app-kit";
import { createContext, useContext, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";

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
 * The program's words and locale for every component of the kit. Optional: without it the
 * components speak the Turkish defaults.
 */
const AppKitProvider = ({
  labels,
  locale = "tr-TR",
  reloadAll,
  children,
}: AppKitProviderProps): ReactElement => {
  const value = useMemo<AppKit>(
    () => ({ labels: mergeLabels(labels), locale, reloadAll }),
    [labels, locale, reloadAll]
  );
  return (
    <AppKitContext.Provider value={value}>{children}</AppKitContext.Provider>
  );
};

/** The labels, locale and reload of the nearest `AppKitProvider` (the defaults without one). */
const useAppKit = (): AppKit => useContext(AppKitContext);

export type { AppKit, AppKitProviderProps };
export { AppKitContext, AppKitProvider, useAppKit };
