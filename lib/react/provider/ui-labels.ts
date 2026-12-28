import type { UiLabels } from "@handijitcom/ui";

/**
 * The Turkish words `@handijitcom/ui`'s components need inside a program (1.8). ui writes no text
 * of its own; `AppKitProvider` hands these to ui's provider under the program's own, so a
 * `FormDialog`'s "Vazgeç" or a `Modal`'s close button is never blank. A program overrides any of
 * them with `AppKitProvider`'s `uiLabels` (or its own `UiProvider` around the kit).
 */
const APP_KIT_UI_LABELS: UiLabels = {
  close: "Kapat",
  closeNotification: "Bildirimi kapat",
  notifications: "Bildirimler",
  cancel: "Vazgeç",
  submit: "Kaydet",
  loading: "Yükleniyor",
  required: "(zorunlu)",
  filters: "Süzgeçler",
  breadcrumb: "Sayfa yolu",
  breadcrumbExpand: "Tüm yolu göster",
  selectPlaceholder: "Seçin",
  passwordShow: "Parolayı göster",
  passwordHide: "Parolayı gizle",
  locale: "tr",
  currency: "TL",
  combobox: {
    searchPlaceholder: "Ara",
    emptyMessage: "Eşleşen yok.",
    loadingMessage: "Yükleniyor",
    clearLabel: "Temizle",
  },
  pagination: {
    label: "Sayfalar",
    previous: "Önceki sayfa",
    next: "Sonraki sayfa",
  },
  dataTable: {
    empty: "Kayıt yok.",
    loading: "Yükleniyor",
    columns: "Sütunlar",
    edit: "Düzenlemek için basın",
    saveFailed: "Kaydedilemedi. Yeniden deneyin.",
    unreadable: "Bu değer okunamadı; yeniden yazın.",
    removeRow: "Satırı kaldır",
  },
  appliedFilters: {
    title: "Süzgeç",
    remove: (group, value) =>
      `${group === "" ? value : `${group}: ${value}`} süzgecini kaldır`,
    clearAll: "Süzgeçleri temizle",
    more: (count) => `+${String(count)} süzgeç daha`,
  },
  appShell: {
    skipToContent: "İçeriğe geç",
    navigation: "Bölümler",
    openNavigation: "Bölümleri aç",
    collapse: "Kenar çubuğunu daralt",
    expand: "Kenar çubuğunu genişlet",
    badge: (count) => `${String(count)} bekleyen`,
    userMenu: "Kullanıcı",
    more: "Daha fazla",
  },
  tour: {
    next: "İleri",
    back: "Geri",
    finish: "Bitir",
    skip: "Turu geç",
    progress: (current, total) => `${String(current)} / ${String(total)}`,
  },
  // 7.2: the calendar's keys, read before its events, and what a move says.
  calendar: {
    instructions:
      "Oklarla gezinin, Enter ile açın; Ctrl ve oklarla taşıyın, Ctrl, Shift ve yukarı ya da aşağı okla kısaltıp uzatın.",
    timelineInstructions:
      "Sağ ve sol okla satırda, yukarı ve aşağı okla satırlar arasında gezinin, Enter ile açın; Ctrl ve oklarla taşıyın, Ctrl, Shift ve sağ ya da sol okla kısaltıp uzatın.",
    cancelled: "İptal",
    more: (count) => `+${String(count)} daha`,
    moved: (title, when) => `${title} taşındı: ${when}`,
  },
  exportActions: {
    label: "Dışa aktar",
    copy: "Kopyala",
    excel: "Excel",
    pdf: "PDF",
    print: "Yazdır",
  },
  steps: { completed: "tamamlandı", current: "şu an", upcoming: "sırada" },
  timeline: { completed: "tamamlandı", current: "şu an", failed: "başarısız" },
  formDialog: {
    discardTitle: "Yazdıklarınız kaydedilmedi",
    discardDescription: "Kaydetmeden kapatırsanız yazdıklarınız silinir.",
    discardSave: "Kaydet ve kapat",
    discardConfirm: "Sil ve kapat",
    discardCancel: "Yazmaya devam et",
  },
  moreActions: "Diğer işlemler",
};

const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * ui labels laid over each other, later layers winning; a group (`appShell`, `formDialog`) is
 * merged key by key, so a program that gives one word of a group keeps the kit's others.
 */
const layerUiLabels = (...layers: (UiLabels | undefined)[]): UiLabels => {
  const merged: Record<string, unknown> = {};
  for (const layer of layers)
    for (const [key, value] of Object.entries(layer ?? {})) {
      const base = merged[key];
      merged[key] =
        isGroup(base) && isGroup(value) ? { ...base, ...value } : value;
    }
  return merged as UiLabels;
};

export { APP_KIT_UI_LABELS, layerUiLabels };
