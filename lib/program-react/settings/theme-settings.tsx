import { SettingsGroup, SettingsRow } from "@handijitcom/app-kit/react";
import type { ThemePreference } from "@handijitcom/electron";
import {
  getTheme,
  onThemeChange,
  setThemePreference,
} from "@handijitcom/electron/renderer";
import { SegmentedControl, toast } from "@handijitcom/ui";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { sayError } from "../say-error";

const THEME_TEXTS = Object.freeze({
  row: "Tema",
  hint: "Yazdırdığınız belgeler değişmez.",
  system: "Bilgisayarınızın ayarına uyar.",
  failed: "Tema değiştirilemedi. Yeniden deneyin.",
});

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Açık" },
  { value: "dark", label: "Koyu" },
  { value: "system", label: "Sistem" },
];

/**
 * Ayarlar › Görünüm (8.32): the light screen, the dark one or the computer's. Main keeps the choice and
 * tells every window of it, so it applies at once; erasing the data or a restored backup leaves it.
 */
const ThemeSettings = (): ReactElement => {
  const [chosen, setChosen] = useState<ThemePreference | null>(null);
  useEffect(() => {
    let isTold = false;
    // Another window may have chosen; what was read before it is older.
    const stop = onThemeChange(({ preference }) => {
      isTold = true;
      setChosen(preference);
    });
    getTheme().then(
      ({ preference }) => {
        if (!isTold) setChosen(preference);
      },
      // Not known: none is shown as chosen, and any may be.
      () => undefined
    );
    return () => {
      isTold = true;
      stop();
    };
  }, []);
  const choose = async (preference: ThemePreference): Promise<void> => {
    const before = chosen;
    setChosen(preference);
    try {
      await setThemePreference(preference);
    } catch (error) {
      setChosen(before);
      toast.error(sayError(error, THEME_TEXTS.failed));
    }
  };
  return (
    <SettingsGroup>
      <SettingsRow
        label={THEME_TEXTS.row}
        hint={chosen === "system" ? THEME_TEXTS.system : THEME_TEXTS.hint}
      >
        {/* Nothing is marked until the preference is read. */}
        <SegmentedControl<ThemePreference>
          label={THEME_TEXTS.row}
          options={THEMES}
          value={chosen ?? ("" as ThemePreference)}
          onChange={(preference) => {
            void choose(preference);
          }}
        />
      </SettingsRow>
    </SettingsGroup>
  );
};

export { THEME_TEXTS, ThemeSettings };
