/**
 * The words of the page templates and the first-run and help parts (1.8, TASARIM §3, §11). Part
 * of `AppKitLabels`; a program overrides any of them through `AppKitProvider`'s `labels`.
 */
type TemplateLabels = {
  /** The shell's foot: Settings and Help under the work items (TASARIM §2). */
  frame: {
    /** The accessible name of the foot's navigation. */
    program: string;
    settings: string;
    help: string;
  };
  home: {
    /** The home page's title. */
    title: string;
    /** The heading of the waiting work. */
    nextUp: string;
    /** The link to the whole list under it. */
    showAll: string;
    /** The line of an empty list. */
    nextUpEmpty: string;
    /** The accessible name of the counted tiles. */
    tiles: string;
  };
  list: {
    /** The ⋯ button of a list ("Silinenleri göster" lives there). */
    more: string;
    /** The extra filter button. */
    filter: string;
    /** The button of an empty filtered result. */
    clearFilter: string;
    /** The line of an empty filtered result. */
    filteredEmpty: string;
    /** The status tabs' accessible name. */
    tabs: string;
  };
  record: {
    /** The accessible name of a record's tabs. */
    tabs: string;
    /** The ⋯ button of the next step bar. */
    moreActions: string;
  };
  settings: {
    title: string;
    save: string;
    /** The notice after a save. */
    saved: string;
    /** The optional features' section. */
    features: string;
    /** Its one sentence. */
    featuresDescription: string;
  };
  reports: {
    title: string;
    /** The line of a program without reports. */
    empty: string;
  };
  help: {
    title: string;
    close: string;
    search: string;
    searchPlaceholder: string;
    /** The heading of the open screen's topics. */
    thisScreen: string;
    allTopics: string;
    empty: string;
    back: string;
    /** The button that opens the screen a topic explains. */
    openScreen: string;
  };
  checklist: {
    title: string;
    progress: (done: number, total: number) => string;
    dismiss: string;
    /** Read after a done item's name. */
    done: string;
  };
  tip: {
    dismiss: string;
  };
  whatsNew: {
    title: string;
    close: string;
  };
  /** The document preview (1.10, TASARIM §3 "Belge önizleme"). */
  document: {
    print: string;
    savePdf: string;
    close: string;
    /** The preview frame's accessible name. */
    preview: (title: string) => string;
    printed: string;
    saved: (fileName: string) => string;
  };
};

const DEFAULT_TEMPLATE_LABELS: TemplateLabels = {
  frame: { program: "Program", settings: "Ayarlar", help: "Yardım" },
  home: {
    title: "Bugün",
    nextUp: "Sırada ne var?",
    showAll: "Tümü",
    nextUpEmpty: "Bekleyen iş yok.",
    tiles: "Bugünün özeti",
  },
  list: {
    more: "Diğer işlemler",
    filter: "Süz",
    clearFilter: "Süzgeci temizle",
    filteredEmpty: "Bu süzgece uyan kayıt yok.",
    tabs: "Durumlar",
  },
  record: { tabs: "Kayıt bölümleri", moreActions: "Diğer işlemler" },
  settings: {
    title: "Ayarlar",
    save: "Kaydet",
    saved: "Kaydedildi.",
    features: "Özellikler",
    featuresDescription:
      "İsteğe bağlı özellikler. Açtığınız özellik menüde ve ilgili ekranlarda görünür.",
  },
  reports: { title: "Raporlar", empty: "Henüz rapor yok." },
  help: {
    title: "Yardım",
    close: "Yardımı kapat",
    search: "Yardımda ara",
    searchPlaceholder: "Ne yapmak istiyorsunuz?",
    thisScreen: "Bu ekran",
    allTopics: "Tüm konular",
    empty: "Aradığınız konu bulunamadı; başka bir sözcük deneyin.",
    back: "Konulara dön",
    openScreen: "Bu ekrana git",
  },
  checklist: {
    title: "Başlarken",
    progress: (done, total) => `${String(done)} / ${String(total)} tamamlandı`,
    dismiss: "Listeyi gizle",
    done: "tamamlandı",
  },
  tip: { dismiss: "İpucunu kapat" },
  whatsNew: { title: "Yenilikler", close: "Devam et" },
  document: {
    print: "Yazdır",
    savePdf: "PDF kaydet",
    close: "Kapat",
    preview: (title) => `${title} önizlemesi`,
    printed: "Yazıcıya gönderildi.",
    saved: (fileName) => `PDF kaydedildi: ${fileName}`,
  },
};

export type { TemplateLabels };
export { DEFAULT_TEMPLATE_LABELS };
