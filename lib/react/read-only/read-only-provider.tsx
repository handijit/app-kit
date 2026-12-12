import type { ReadOnlyNotice } from "@handijitcom/app-kit";
import { createContext, useContext } from "react";
import type { ReactElement, ReactNode } from "react";

type ReadOnlyProviderProps = {
  /** Why the program is read-only (from its license state), or null while writing is allowed. */
  notice: ReadOnlyNotice | null;
  /** The program. */
  children: ReactNode;
};

const ReadOnlyContext = createContext<ReadOnlyNotice | null>(null);

/**
 * Tells every `WriteButton` and `ReadOnlyBanner` below whether the program is read-only. The
 * program computes the notice once, from its license state, at the top of the window.
 */
const ReadOnlyProvider = ({
  notice,
  children,
}: ReadOnlyProviderProps): ReactElement => (
  <ReadOnlyContext.Provider value={notice}>{children}</ReadOnlyContext.Provider>
);

/** Why the program is read-only right now; null while writing is allowed (or without a provider). */
const useReadOnly = (): ReadOnlyNotice | null => useContext(ReadOnlyContext);

export type { ReadOnlyProviderProps };
export { ReadOnlyProvider, useReadOnly };
