import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { ProgramBridge, ProgramClient } from "@handijitcom/app-kit";
import { DataRoundContext } from "@handijitcom/app-kit/react";

/** What a program's frame keeps for its screens: the client and the seen marks. */
type ProgramState = {
  readonly client: ProgramClient;
  /** What this user has seen and closed; null while it loads. */
  readonly seen: readonly string[] | null;
  readonly markSeen: (key: string) => Promise<void>;
};

const ProgramStateContext = createContext<ProgramState | null>(null);

/**
 * A restore, or an import taken back, changes everything a screen has read, without a write of its
 * own to tell it.
 */
type RestoreState = {
  /** How many of them there were; a load reads again when it grows. */
  readonly round: number;
  /** Which file is open: what is typed over the values of one is dropped with it (8.34). */
  readonly file: number;
  /** Says that another file is in place. */
  readonly restored: () => void;
  /** Says that many rows were written: the loads read again and what is typed stays. */
  readonly written: () => void;
  /** Grows when the open screen is to be drawn anew (8.11). */
  readonly screen: number;
  /** Says that rows written before are gone again (8.11). */
  readonly takenBack: () => void;
};

/** Without a program's frame (a part shown alone) there is nobody to tell. */
const tellNobody = (): void => undefined;
const RestoreContext = createContext<RestoreState>({
  round: 0,
  file: 0,
  restored: tellNobody,
  written: tellNobody,
  screen: 0,
  takenBack: tellNobody,
});

/** The marks with more of them: an answer that left main earlier takes no later mark back. */
const withMarks = (
  marks: readonly string[] | null,
  more: readonly string[]
): readonly string[] =>
  marks === null ? more : [...new Set([...marks, ...more])];

/** Loads the seen marks once. */
const ProgramStateProvider = ({
  client,
  listen,
  children,
}: {
  client: ProgramClient;
  /** The bridge's `on`: a write of the program's other window is heard over it (8.14). */
  listen?: ProgramBridge["on"];
  children: ReactNode;
}): ReactElement => {
  const [seen, setSeen] = useState<readonly string[] | null>(null);
  useEffect(() => {
    client.seen.list().then(
      (kept) => setSeen((now) => withMarks(now, kept)),
      () => setSeen((now) => withMarks(now, []))
    );
  }, [client]);
  const [round, setRound] = useState(0);
  const [file, setFile] = useState(0);
  const [drawn, setDrawn] = useState(0);
  // What is being typed stays, as after the window's own write: the loads read again.
  useEffect(
    () => listen?.("program:changed", () => setRound((value) => value + 1)),
    [listen]
  );
  const restore = useMemo(() => {
    const written = (): void => setRound((value) => value + 1);
    return {
      round,
      file,
      restored: () => {
        written();
        setFile((value) => value + 1);
      },
      written,
      screen: drawn,
      takenBack: () => {
        written();
        setDrawn((value) => value + 1);
      },
    };
  }, [round, file, drawn]);
  const value: ProgramState = {
    client,
    seen,
    // What the user closes goes at once; the file is written behind it. While the marks still load,
    // the answer brings them all.
    markSeen: async (key) => {
      setSeen((now) => (now === null ? null : withMarks(now, [key])));
      const kept = await client.seen.mark(key);
      setSeen((now) => withMarks(now, kept));
    },
  };
  return (
    <ProgramStateContext.Provider value={value}>
      <RestoreContext.Provider value={restore}>
        <DataRoundContext.Provider value={round}>
          {children}
        </DataRoundContext.Provider>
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

/**
 * 8.11: tells every open screen that rows written before are gone again, for a program's own "Geri
 * al" of many rows (`ImportPage` tells it by itself). Every `useLoad` reads again and the open
 * screen is drawn anew, a form filled from what it had read too; with unsaved work on it the screen
 * stays and only its loads read again.
 */
const useTakenBack = (): (() => void) => useContext(RestoreContext).takenBack;

export type { ProgramState };
export {
  ProgramStateProvider,
  RestoreContext,
  useProgramClient,
  useProgramState,
  useSeen,
  useTakenBack,
};
