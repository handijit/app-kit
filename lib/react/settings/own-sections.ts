import { createContext } from "react";
import type { ReactNode } from "react";

import type { SettingsSectionId } from "./settings-sections";

/** A section every program's Ayarlar has without naming it. */
type OwnSettingsSection = {
  readonly id: Exclude<SettingsSectionId, "company">;
  readonly content: ReactNode;
};

/** The sections `ProgramFrame` brings to `SettingsPage` (8.16). */
const OwnSettingsSectionsContext = createContext<readonly OwnSettingsSection[]>(
  []
);

export type { OwnSettingsSection };
export { OwnSettingsSectionsContext };
