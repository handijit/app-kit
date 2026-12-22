import { createContext, useContext } from "react";

/** The settings section a component is drawn in (`SettingsPage`), or null outside one. */
const SettingsSectionContext = createContext<string | null>(null);

/** The id of the settings section around, or null. */
const useSettingsSection = (): string | null =>
  useContext(SettingsSectionContext);

export { SettingsSectionContext, useSettingsSection };
