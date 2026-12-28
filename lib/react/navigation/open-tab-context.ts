import { createContext, useContext } from "react";

/** The open tab a screen stands in (`NavigationProvider` `tabs`). */
type OpenTabScope = {
  readonly id: number;
  /** Puts the tab on view. */
  readonly show: () => void;
  /** What the screen had chosen, by name; it outlives the screen (`useTabState`). */
  readonly kept: Map<string, unknown>;
  /** Names the tab; `own`: the screen said it itself (`useTabTitle`), over what its page says. */
  readonly name: (title: string, isOwn: boolean) => void;
};

/** Null without tabs, and in the shell around them. */
const OpenTabContext = createContext<OpenTabScope | null>(null);

const useOpenTab = (): OpenTabScope | null => useContext(OpenTabContext);

export type { OpenTabScope };
export { OpenTabContext, useOpenTab };
