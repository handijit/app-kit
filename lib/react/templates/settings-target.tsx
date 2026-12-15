import { createContext, useContext, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

/** A settings section asked for from elsewhere (the trial's "Abone ol"), until the page opens it. */
type SettingsTarget = {
  readonly section: string | null;
  readonly request: (section: string) => void;
  readonly consume: () => void;
};

const SettingsTargetContext = createContext<SettingsTarget | null>(null);

/**
 * Holds the settings section asked for (3.1): a frame's "Abone ol" asks for "Abonelik", goes to
 * the settings screen, and `SettingsPage` opens that section and takes the request.
 */
const SettingsTargetProvider = ({
  children,
}: {
  children: ReactNode;
}): ReactElement => {
  const [section, setSection] = useState<string | null>(null);
  const value = useMemo(
    () => ({
      section,
      request: (next: string) => setSection(next),
      consume: () => setSection(null),
    }),
    [section]
  );
  return (
    <SettingsTargetContext.Provider value={value}>
      {children}
    </SettingsTargetContext.Provider>
  );
};

/** The asked-for section and its request, or null outside a provider. */
const useSettingsTarget = (): SettingsTarget | null =>
  useContext(SettingsTargetContext);

export type { SettingsTarget };
export { SettingsTargetProvider, useSettingsTarget };
