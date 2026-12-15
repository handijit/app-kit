import { createContext, useContext, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { ProgramClient } from "@handijitcom/app-kit";

/** What a program's frame keeps for its screens: the client, the features and the seen marks. */
type ProgramState = {
  readonly client: ProgramClient;
  /** The features turned on; null while they load. */
  readonly features: readonly string[] | null;
  readonly setFeature: (id: string, isOn: boolean) => Promise<void>;
  /** What this user has seen and closed; null while it loads. */
  readonly seen: readonly string[] | null;
  readonly markSeen: (key: string) => Promise<void>;
};

const ProgramStateContext = createContext<ProgramState | null>(null);

/** Loads the features (the defaults until any was switched) and the seen marks once. */
const ProgramStateProvider = ({
  client,
  defaultFeatures,
  children,
}: {
  client: ProgramClient;
  defaultFeatures: readonly string[];
  children: ReactNode;
}): ReactElement => {
  const [features, setFeatures] = useState<readonly string[] | null>(null);
  const [seen, setSeen] = useState<readonly string[] | null>(null);
  useEffect(() => {
    client.features.list().then(
      (stored) => setFeatures(stored ?? defaultFeatures),
      () => setFeatures(defaultFeatures)
    );
    client.seen.list().then(setSeen, () => setSeen([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per client
  }, [client]);
  const value: ProgramState = {
    client,
    features,
    setFeature: async (id, isOn) =>
      setFeatures(await client.features.set(id, isOn)),
    seen,
    markSeen: async (key) => setSeen(await client.seen.mark(key)),
  };
  return (
    <ProgramStateContext.Provider value={value}>
      {children}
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

/** The optional features (Ayarlar > Özellikler): which are on, and their switch. */
const useFeatures = (): {
  readonly enabled: readonly string[];
  readonly isLoading: boolean;
  readonly isOn: (id: string) => boolean;
  readonly set: (id: string, isOn: boolean) => Promise<void>;
} => {
  const { features, setFeature } = useProgramState();
  const enabled = features ?? [];
  return {
    enabled,
    isLoading: features === null,
    isOn: (id) => enabled.includes(id),
    set: setFeature,
  };
};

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
  useFeatures,
  useProgramClient,
  useProgramState,
  useSeen,
};
