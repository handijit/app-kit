import { LicenseSettings } from "@handijitcom/license/react";
import type { ReactElement } from "react";

/** The settings section of the license: Ayarlar > Lisans. */
const LICENSE_SECTION = "license";

/**
 * Ayarlar > Lisans, the same in every program (as `BackupSettings`): the license's holder, its
 * key (only the last four symbols shown), its state, its last day ("Süresiz" for a lifetime
 * license), the last check and "Şimdi denetle" (`@handijitcom/license`'s `LicenseSettings`). Give
 * it as the section `LICENSE_SECTION`, labelled "Lisans", of `SettingsPage`.
 */
const LicenseSettingsSection = (): ReactElement => (
  <LicenseSettings isEmbedded />
);

export { LICENSE_SECTION, LicenseSettingsSection };
