import { DEFAULT_FEATURE_LABELS } from "./feature-labels";
import type { FeatureLabels } from "./feature-labels";
import { DEFAULT_TEMPLATE_LABELS } from "./template-labels";
import type { TemplateLabels } from "./template-labels";
import { mergeTexts } from "../texts/merge-texts";
import type { TextOverrides } from "../texts/merge-texts";

/** The read-only mode's texts as the shell draws it (the program's notice gives the line). */
type ReadOnlyLabels = {
  /** The accessible name of the banner. */
  label: string;
};

/** Every word the kit shows. Turkish by default; a program overrides any of them. */
type AppKitLabels = FeatureLabels & {
  /** The page templates, first run and help (1.8). */
  templates: TemplateLabels;
  shell: {
    /** The accessible name of the sidebar's navigation. */
    navigation: string;
    /** The toolbar button that opens the command palette. */
    commands: string;
    /** The skip link to the screen (ui's `AppShell`). */
    skipToContent: string;
    /** The narrow window's menu button. */
    openNavigation: string;
    /** The sidebar's toggle, expanded. */
    collapse: string;
    /** The sidebar's toggle, on the icon rail. */
    expand: string;
    /** A section's count as a screen reader reads it. */
    badge: (count: number) => string;
    /** 8.34: the accessible name of the strip of open tabs. */
    openTabs: string;
    /** A tab's × as a screen reader reads it. */
    closeTab: (name: string) => string;
    /** The button of a record that is gone, in its own tab. */
    closeThisTab: string;
    /** The accessible name of the strip of figures at the window's foot. */
    statusBar: string;
    /** Its button that hides the amounts. */
    hideAmounts: string;
    /** Its button that shows them again. */
    showAmounts: string;
    /** A hidden amount as a screen reader reads it. */
    hiddenAmount: string;
  };
  page: {
    /** The accessible name of every screen's back button (the history, 6.0). */
    back: string;
    /** Its tooltip, with the shortcut. */
    backHint: string;
  };
  /** 6.0: `PhotoDropZone`. */
  photos: {
    label: string;
    drop: string;
    hint: string;
    remove: string;
    tag: string;
    /** `{name}` and `{max}` are put in. */
    tooLarge: string;
    unreadable: string;
  };
  table: {
    /** The header checkbox. */
    selectAll: string;
    /** A row's checkbox. */
    selectRow: string;
    /** The empty state's title when the screen gives none. */
    empty: string;
    /** The line of a list that could not be loaded. */
    failed: string;
    /** Its retry button. */
    retry: string;
    /** The footer count: "12 kayıt", "12 / 40 kayıt", "200+ kayıt". */
    rows: (shown: string, total: string | null, isOpenEnded: boolean) => string;
    /** The footer's selection prefix: "3 seçili · ". */
    selected: (count: string) => string;
  };
  search: {
    /** The accessible name of the search box. */
    label: string;
    /** Its placeholder. */
    placeholder: string;
    /** The accessible name of the result list. */
    results: string;
    /** The line of a search without a hit. */
    empty: string;
    /** The line of a search that failed. */
    failed: string;
  };
  settings: {
    /** The accessible name of the settings section list. */
    sections: string;
  };
  readOnly: ReadOnlyLabels;
  errors: {
    /** A failure without a message written for the user. */
    unexpected: string;
    /** After a summary ("Yedek alınamadı") whose reason is not known (`failureText`). */
    unchanged: string;
    /** The title of a screen a render error stopped (`ScreenErrorBoundary`). */
    screenTitle: string;
    /** Its explanation. */
    screenDescription: string;
    /** Its button, which reloads the window. */
    reload: string;
  };
  /** The question before unsaved changes are dropped (`UnsavedWorkGuard`). */
  unsavedWork: {
    title: string;
    description: string;
    /** Save by the screen's own way, then go on; offered by a screen that gives one. */
    save: string;
    /** Go on and drop them. */
    confirm: string;
    /** The same as an open tab is closed. */
    descriptionClose: string;
    saveClose: string;
    confirmClose: string;
    /** Stay with the work. */
    cancel: string;
  };
  /** Main's question about a write ("Yine de yazılsın mı?"), its sentence between these. */
  acceptQuestion: {
    title: string;
    /** Write it all the same. */
    confirm: string;
    /** The main button: back to the form, in the box the question is about. */
    cancel: string;
  };
  /** Main's question when a window with unsaved changes is closed (`will-prevent-unload`). */
  unload: {
    title: string;
    message: string;
    detail: string;
    /** Close without saving. */
    leave: string;
    /** Keep the window. */
    stay: string;
  };
};

/** A program's overrides: any label of any section. */
type AppKitLabelOverrides = TextOverrides<AppKitLabels>;

const DEFAULT_READ_ONLY_LABELS: ReadOnlyLabels = {
  label: "Salt okunur kullanım",
};

/** The Turkish defaults, as Stok Takip Programı wrote them. */
const DEFAULT_LABELS: AppKitLabels = {
  shell: {
    navigation: "Bölümler",
    commands: "Komutlar",
    skipToContent: "İçeriğe geç",
    openNavigation: "Bölümleri aç",
    collapse: "Kenar çubuğunu daralt",
    expand: "Kenar çubuğunu genişlet",
    badge: (count) => `${String(count)} bekleyen`,
    openTabs: "Açık sekmeler",
    closeTab: (name) => `${name} sekmesini kapat`,
    closeThisTab: "Sekmeyi kapat",
    statusBar: "Durum çubuğu",
    hideAmounts: "Gizle",
    showAmounts: "Göster",
    hiddenAmount: "gizli",
  },
  page: {
    back: "Geri",
    backHint: "Geri (Alt+←)",
  },
  photos: {
    label: "Fotoğraflar",
    drop: "Fotoğrafları buraya sürükleyip bırakın ya da tıklayıp seçin",
    hint: "JPG, PNG ya da WebP; birden çok fotoğraf birlikte eklenebilir",
    remove: "Kaldır",
    tag: "Etiket",
    tooLarge: "{name} çok büyük (en çok {max}).",
    unreadable: "Fotoğraf okunamadı. Dosyayı denetleyip yeniden deneyin.",
  },
  table: {
    selectAll: "Tümünü seç",
    selectRow: "Seç",
    empty: "Kayıt yok",
    failed: "Liste yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin.",
    retry: "Yeniden dene",
    rows: (shown, total, isOpenEnded) =>
      total === null
        ? `${shown}${isOpenEnded ? "+" : ""} kayıt`
        : `${shown} / ${total} kayıt`,
    selected: (count) => `${count} seçili · `,
  },
  search: {
    label: "Ara",
    placeholder: "Ara",
    results: "Arama sonuçları",
    empty: "Eşleşen kayıt yok; başka bir sözcük deneyin.",
    failed: "Arama yapılamadı; yeniden deneyin.",
  },
  settings: {
    sections: "Ayar bölümleri",
  },
  readOnly: DEFAULT_READ_ONLY_LABELS,
  errors: {
    unexpected:
      "İşlem tamamlanamadı; kayıtlarınız değişmedi. Yeniden deneyin; sürerse programı kapatıp açın.",
    unchanged:
      "kayıtlarınız değişmedi. Yeniden deneyin; sürerse programı kapatıp açın.",
    screenTitle: "Bir şeyler ters gitti",
    screenDescription:
      "Bu ekran beklenmedik bir hatayla durdu. Verileriniz yerinde; yeniden yükleyerek devam edebilirsiniz.",
    reload: "Yeniden yükle",
  },
  unsavedWork: {
    title: "Yazdıklarınız kaydedilmedi",
    description: "Kaydetmeden çıkarsanız yazdıklarınız silinir.",
    save: "Kaydet ve çık",
    confirm: "Sil ve çık",
    descriptionClose: "Kaydetmeden kapatırsanız yazdıklarınız silinir.",
    saveClose: "Kaydet ve kapat",
    confirmClose: "Sil ve kapat",
    cancel: "Ekranda kal",
  },
  acceptQuestion: {
    title: "Kaydetmeden önce",
    confirm: "Evet, yine de",
    cancel: "Düzelt",
  },
  unload: {
    title: "Yazdıklarınız kaydedilmedi",
    message: "Yazdıklarınız kaydedilmedi",
    detail: "Program kapanırsa açık ekrana yazdıklarınız silinir.",
    leave: "Sil ve kapat",
    stay: "Programda kal",
  },
  templates: DEFAULT_TEMPLATE_LABELS,
  ...DEFAULT_FEATURE_LABELS,
};

/** The defaults (or `base`) with a program's overrides laid over them, at any depth (`mergeTexts`). */
const mergeLabels = (
  overrides?: AppKitLabelOverrides,
  base: AppKitLabels = DEFAULT_LABELS
): AppKitLabels => mergeTexts(base, overrides);

export type { AppKitLabelOverrides, AppKitLabels, ReadOnlyLabels };
export { DEFAULT_LABELS, mergeLabels };
