import { createContext, useContext, useEffect, useState } from "react";

/** Sets the record's identity the shell's title shows after the list's name (or clears it). */
type SetTrail = (identity: string | null) => void;

const ShellTrailContext = createContext<SetTrail | null>(null);

/** The shell's state of the trail: the identity on screen and its setter. */
const useTrailState = (): [string | null, SetTrail] =>
  useState<string | null>(null);

/**
 * Puts the open record's identity in the shell's title, "İş emirleri / 34 ABC 123 · Ahmet Yılmaz"
 * (TASARIM §2), while the screen is on; `RecordPage` calls it. Outside `AppShell` it does nothing.
 */
const useShellTrail = (identity: string | undefined): void => {
  const setTrail = useContext(ShellTrailContext);
  useEffect(() => {
    if (setTrail === null || identity === undefined) return undefined;
    setTrail(identity);
    return () => setTrail(null);
  }, [setTrail, identity]);
};

export type { SetTrail };
export { ShellTrailContext, useShellTrail, useTrailState };
