import type { ReadOnlyNotice } from "@handijitcom/app-kit";
import { UiProvider, useUi } from "@handijitcom/ui";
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
 * Tells every `WriteButton` and `ReadOnlyBanner` below whether the program is read-only, and closes
 * the editable cells of every table there with the notice's sentence (8.36, ui's `readOnlyReason`).
 * The program computes the notice once, from its license state, at the top of the window; a page
 * whose record is closed gives its own.
 */
const ReadOnlyProvider = ({
  notice,
  children,
}: ReadOnlyProviderProps): ReactElement => {
  const { linkComponent, labels, hasOneLineCells } = useUi();
  return (
    <ReadOnlyContext.Provider value={notice}>
      <UiProvider
        linkComponent={linkComponent}
        labels={labels}
        hasOneLineCells={hasOneLineCells}
        readOnlyReason={notice?.tooltip}
      >
        {children}
      </UiProvider>
    </ReadOnlyContext.Provider>
  );
};

/** Why the program is read-only right now; null while writing is allowed (or without a provider). */
const useReadOnly = (): ReadOnlyNotice | null => useContext(ReadOnlyContext);

export type { ReadOnlyProviderProps };
export { ReadOnlyProvider, useReadOnly };
