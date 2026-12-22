import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { ProgramClient } from "@handijitcom/app-kit";

/** What a program's frame keeps for its screens: the client and the seen marks. */
type ProgramState = {
  readonly client: ProgramClient;
  /** What this user has seen and closed; null while it loads. */
  readonly seen: readonly string[] | null;
  readonly markSeen: (key: string) => Promise<void>;
};

const ProgramStateContext = createContext<ProgramState | null>(null);

/** A restore changes everything a screen has read, without a write of its own to tell it. */
type RestoreState = {
  /** How many restores there were; a load reads again when it grows. */
  readonly round: number;
  /** Says that another file is in place. */
  readonly restored: () => void;
};

/** Without a program's frame (a part shown alone) there is nobody to tell. */
const RestoreContext = createContext<RestoreState>({
  round: 0,
  restored: () => undefined,
});

/** Loads the seen marks once. */
const ProgramStateProvider = ({
  client,
  children,
}: {
  client: ProgramClient;
  children: ReactNode;
}): ReactElement => {
  const [seen, setSeen] = useState<readonly string[] | null>(null);
  useEffect(() => {
    client.seen.list().then(setSeen, () => setSeen([]));
  }, [client]);
  const [round, setRound] = useState(0);
  const restore = useMemo(
    () => ({ round, restored: () => setRound((value) => value + 1) }),
    [round]
  );
  const value: ProgramState = {
    client,
    seen,
    markSeen: async (key) => setSeen(await client.seen.mark(key)),
  };
  return (
    <ProgramStateContext.Provider value={value}>
      <RestoreContext.Provider value={restore}>
        {children}
      </RestoreContext.Provider>
    </ProgramStateContext.Provider>
  );
};

const useProgramState = (): ProgramState => {
  const state = useContext(ProgramStateContext);
  if (state === null)
    throw new Error("A program hook needs ProgramFrame above it.");
  return state;
};

/** The program's client (`createProgramClient` over the frame's bridge). */
const useProgramClient = (): ProgramClient => useProgramState().client;

/**
 * Whether this user has seen and closed something (a start checklist, a screen's tip, the news of
 * a version), kept by main for the user, not in the page: `isSeen` is null while it loads, so
 * nothing flashes.
 */
const useSeen = (
  key: string
): {
  readonly isSeen: boolean | null;
  readonly markSeen: () => Promise<void>;
} => {
  const { seen, markSeen } = useProgramState();
  return {
    isSeen: seen === null ? null : seen.includes(key),
    markSeen: () => markSeen(key),
  };
};

export type { ProgramState };
export {
  ProgramStateProvider,
  RestoreContext,
  useProgramClient,
  useProgramState,
  useSeen,
};
