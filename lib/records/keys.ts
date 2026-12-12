import type { KeyBinding } from "@handijitcom/app-kit";

/** The keys of a record screen, for the keyboard map (`KeyboardMap`, the command palette). */
const RECORD_KEYS: readonly KeyBinding[] = [
  {
    id: "records.new",
    shortcut: "Mod+N",
    label: "Yeni kayıt",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.save",
    shortcut: "Mod+S",
    label: "Kaydet",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.save-new",
    shortcut: "Mod+Shift+S",
    label: "Kaydet ve yeni kayda geç",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.search",
    shortcut: "Mod+F",
    label: "Listede ara",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.remove",
    shortcut: "Delete",
    label: "Sil (geri alınabilir)",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.print",
    shortcut: "Mod+P",
    label: "Yazdır",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.export",
    shortcut: "Mod+Shift+E",
    label: "Dışa aktar (Excel)",
    group: "Kayıtlar",
    scope: "records",
  },
  {
    id: "records.import",
    shortcut: "Mod+O",
    label: "Dosyadan içe aktar",
    group: "Kayıtlar",
    scope: "records",
  },
];

export { RECORD_KEYS };
