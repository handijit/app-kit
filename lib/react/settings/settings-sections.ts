/**
 * The sections Ayarlar may have, in their order: a closed list (TASARIM §2 "Menü mü, Ayarlar mı").
 * Settings are about the program itself. A record of the business is a menu item, a small list a
 * tab of its page, a rule the "Kurallar" tab of the page it is about (`ListPage` `panel`,
 * `RulesPanel`).
 */
const SETTINGS_SECTION_NAMES = Object.freeze({
  company: "Firma",
  messages: "Mesaj metinleri",
  series: "Belge serileri",
  documents: "Belge seçenekleri",
  devices: "Cihazlar",
  display: "Görünüm",
  transfer: "İçe ve dışa aktarma",
  backup: "Yedekleme",
  sample: "Örnek veri",
  license: "Lisans",
} as const);

/** A section of Ayarlar. */
type SettingsSectionId = keyof typeof SETTINGS_SECTION_NAMES;

/** The ids in the order Ayarlar shows them. */
const SETTINGS_SECTION_IDS = Object.freeze(
  Object.keys(SETTINGS_SECTION_NAMES) as SettingsSectionId[]
);

/** Refuses a section that does not belong to Ayarlar, for a program that is not type-checked. */
const assertSettingsSection = (id: string): void => {
  if (Object.hasOwn(SETTINGS_SECTION_NAMES, id)) return;
  throw new Error(
    `@handijitcom/app-kit: "${id}" is not a section of Ayarlar (${SETTINGS_SECTION_IDS.join(", ")}). A record is a menu item, a small list a tab of its page, a rule the "Kurallar" tab of the page it is about (ListPage's panel, RulesPanel).`
  );
};

export type { SettingsSectionId };
export { assertSettingsSection, SETTINGS_SECTION_IDS, SETTINGS_SECTION_NAMES };
