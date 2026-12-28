import type { PeriodChoice } from "../format/period";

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
    /** 8.15: under a list longer than it shows, when there is no link to the whole. */
    shown: (shown: number, total: number) => string;
    /** The line of an empty list. */
    nextUpEmpty: string;
    /** The accessible name of the counted tiles. */
    tiles: string;
    /** A tile's way on when it gives none. */
    open: string;
    /** A waiting row's button when it has no step of its own. */
    openRecord: string;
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
    /** 8.15: brings the rows of a list that are not on the screen yet. */
    showMore: string;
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
  };
  reports: {
    title: string;
    /** The line of a program without reports. */
    empty: string;
  };
  help: {
    title: string;
    /** The heading over the open screen's topics in the panel (2.0). */
    related: string;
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
    /** The heading of the program's own keyboard shortcuts. */
    shortcuts: string;
  };
  checklist: {
    title: (steps: number) => string;
    /** The progress bar's accessible name. */
    progressLabel: string;
    progress: (done: number, total: number) => string;
    /** An open job's button when it gives none. */
    start: string;
    dismiss: string;
    /** Read after a done item's name. */
    done: string;
  };
  tip: {
    title: string;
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
    /** The preview could not be opened (2.4). */
    previewFailed: string;
  };
  /** Ayarlar › Firma's logo, printed only (4.4, ORTAK §15). */
  logo: {
    label: string;
    hint: string;
    upload: string;
    change: string;
    remove: string;
    preview: string;
    working: string;
    notImage: string;
    failed: string;
  };
  /** The guided tours (4.4, TASARIM §11 "Rehber turları"). */
  tours: {
    /** Yardım's list of tours. */
    heading: string;
    /** The first start's offer. */
    offerTitle: string;
    offerText: string;
    offerStart: string;
    offerLater: string;
  };
  /** 8.32: a field both typed in and picked from. */
  suggest: {
    /** The button that takes the picked record back, by the list's name. */
    clear: (label: string) => string;
  };
  /** 8.32: a customer's debt written by hand. */
  charge: {
    title: string;
    correct: string;
    amount: string;
    amountRequired: string;
    date: string;
    dateRequired: string;
    dateAhead: string;
    description: string;
    save: string;
    failed: string;
  };
  /** 8.32: a discount on the whole of a job or a document. */
  discount: {
    name: string;
    unreadable: string;
    negative: string;
    tooLarge: string;
  };
  /** The one period picker (8.32). */
  period: {
    label: string;
    from: string;
    to: string;
    /** Takes a narrowed period back to every day. */
    showAll: string;
    choices: Record<PeriodChoice | "custom", string>;
  };
  /** A customer's account, the cari kart (4.2, UX.md item 8). */
  account: {
    /** "1.200,00 TL borçlu" (TASARIM §9: never a signed balance). */
    owes: (amount: string) => string;
    /** "8.625,00 TL borç · 2 gün gecikti": all of it is late. */
    owesLate: (amount: string, days: number) => string;
    /** "8.625,00 TL borç", before `late`: a part of it is late. */
    owesPartlyLate: (amount: string) => string;
    /** "gecikmiş 2.875,00 TL (2 gün)"; without the days where a column of its own says them. */
    late: (amount: string, days?: number) => string;
    /** "50,00 TL alacaklı". */
    inCredit: (amount: string) => string;
    /** A closed account's balance in a cell or value: "–", as every empty value reads. */
    settled: string;
    closed: string;
    /** "vadesi 10.12.2026" (overdue or not, the colour tells). */
    due: (date: string) => string;
    currentDebt: string;
    statement: string;
    from: string;
    to: string;
    print: string;
    export: string;
    date: string;
    document: string;
    debit: string;
    credit: string;
    balance: string;
    /** 8.32: the same three of a statement whose rows say what they are (`type`). */
    typed: { debit: string; credit: string; balance: string };
    type: string;
    number: string;
    about: string;
    description: string;
    /** The same three columns of an account with a supplier (8.20): paid to them, billed by them, left. */
    supplier: { debit: string; credit: string; balance: string };
    statementEmpty: string;
    /** The same with every day asked for. */
    statementNone: string;
    /** The statement's first row: what was owed before its range. */
    carried: string;
    collect: string;
    amount: string;
    method: string;
    cash: string;
    card: string;
    transfer: string;
    amountRequired: string;
    collectFailed: string;
    /** 8.32: more is typed than is owed; both amounts with their currency. */
    collectExcess: (remaining: string, typed: string) => string;
    collectExcessConfirm: string;
    /** The bank account a transfer goes to (7.2). */
    bank: string;
    bankPlaceholder: string;
    bankRequired: string;
    /** A document paid in several ways (7.2): each line by its place, then the balance. */
    payments: string;
    paymentMethodOf: (line: number) => string;
    paymentAmountOf: (line: number) => string;
    bankOf: (line: number) => string;
    addPayment: string;
    removePayment: (line: number) => string;
    /** Why "Ödeme ekle" waits. */
    nothingRemains: string;
    total: string;
    paid: string;
    remaining: string;
    change: string;
    overpaid: (amount: string) => string;
    /** Who owes, how much and since when (7.2). */
    debtors: string;
    debtorsEmpty: string;
    oldestDebt: string;
    dueDate: string;
    overdue: string;
    overdueDays: (days: number) => string;
    selectAll: string;
    selectRow: (name: string) => string;
    customer: string;
    phone: string;
    goToCustomer: string;
  };
};

const DEFAULT_TEMPLATE_LABELS: TemplateLabels = {
  frame: { program: "Program", settings: "Ayarlar", help: "Yardım" },
  home: {
    title: "Bugün",
    nextUp: "Sırada ne var?",
    showAll: "Tümü",
    shown: (shown, total) =>
      `${String(total)} işten ilk ${String(shown)} tanesi`,
    nextUpEmpty: "Bekleyen iş yok.",
    tiles: "Bugünün özeti",
    open: "Listeyi gör",
    openRecord: "Aç",
  },
  list: {
    more: "Diğer işlemler",
    filter: "Süz",
    clearFilter: "Süzgeci temizle",
    filteredEmpty: "Bu süzgece uyan kayıt yok.",
    showMore: "Daha fazla göster",
    tabs: "Durumlar",
  },
  record: { tabs: "Kayıt bölümleri", moreActions: "Diğer işlemler" },
  settings: {
    title: "Ayarlar",
    save: "Kaydet",
    saved: "Kaydedildi.",
  },
  reports: { title: "Raporlar", empty: "Henüz rapor yok." },
  help: {
    title: "Yardım",
    related: "Bu ekranla ilgili",
    close: "Yardımı kapat",
    search: "Yardımda ara",
    searchPlaceholder: "Ne yapmak istiyorsunuz?",
    thisScreen: "Bu ekran",
    allTopics: "Tüm konular",
    empty: "Aradığınız konu bulunamadı; başka bir sözcük deneyin.",
    back: "Konulara dön",
    openScreen: "Bu ekrana git",
    shortcuts: "Bu programın kısayolları",
  },
  checklist: {
    title: (steps) =>
      `Hoş geldiniz. Programı ${String(steps)} adımda hazırlayın`,
    progressLabel: "Hazırlık",
    start: "Başla",
    progress: (done, total) => `${String(done)} / ${String(total)} tamamlandı`,
    dismiss: "Listeyi gizle",
    done: "tamamlandı",
  },
  tip: { title: "İpucu", dismiss: "Anladım" },
  whatsNew: { title: "Yenilikler", close: "Devam et" },
  document: {
    print: "Yazdır",
    savePdf: "PDF kaydet",
    close: "Kapat",
    preview: (title) => `${title} önizlemesi`,
    printed: "Yazıcıya gönderildi.",
    saved: (fileName) => `PDF kaydedildi: ${fileName}`,
    previewFailed:
      "Önizleme açılamadı. Pencereyi kapatıp yeniden deneyin; yazdırma ve PDF kaydetme yine çalışır.",
  },
  logo: {
    label: "Logo",
    hint: "Logo yalnız yazdırılan belgelerde görünür. PNG, JPG ya da SVG seçin.",
    upload: "Logo yükle",
    change: "Değiştir",
    remove: "Kaldır",
    preview: "Firma logosu",
    working: "Logo kaydediliyor.",
    notImage:
      "Bu dosya kullanılamıyor. PNG, JPG ya da yalnız çizim içeren bir SVG seçin.",
    failed: "Logo kaydedilemedi. Yeniden deneyin.",
  },
  tours: {
    heading: "Rehber turları",
    offerTitle: "Programı birlikte tanıyalım mı?",
    offerText:
      "Kısa bir tur menüleri ve günlük işin adımlarını ekran üstünde gösterir. Turları sonra Yardım'dan da başlatabilirsiniz.",
    offerStart: "Turu başlat",
    offerLater: "Sonra",
  },
  suggest: { clear: (label) => `${label}: seçimi kaldır` },
  charge: {
    title: "Borç yaz",
    correct: "Borcu düzelt",
    amount: "Tutar",
    amountRequired: "Borcun tutarını yazın.",
    date: "Tarih",
    dateRequired: "Borcun gününü seçin.",
    dateAhead: "Bugünden ileri bir gün olamaz.",
    description: "Açıklama",
    save: "Kaydet",
    failed: "Borç kaydedilemedi",
  },
  discount: {
    name: "İskonto",
    unreadable: "Tutar (250) ya da yüzde (%10) yazın.",
    negative: "İskonto eksi olamaz.",
    tooLarge: "Yüzde en çok %100 olabilir.",
  },
  period: {
    label: "Dönem",
    from: "Başlangıç",
    to: "Bitiş",
    showAll: "Tümünü göster",
    choices: {
      today: "Bugün",
      month: "Bu ay",
      lastMonth: "Geçen ay",
      year: "Bu yıl",
      lastYear: "Geçen yıl",
      all: "Tümü",
      custom: "Seçilen tarihler",
    },
  },
  account: {
    owes: (amount) => `${amount} borçlu`,
    owesLate: (amount, days) =>
      `${amount} borç · ${String(days)}\u00a0gün gecikti`,
    owesPartlyLate: (amount) => `${amount} borç`,
    late: (amount, days) =>
      `gecikmiş ${amount}${days === undefined ? "" : ` (${String(days)}\u00a0gün)`}`,
    inCredit: (amount) => `${amount} alacaklı`,
    settled: "–",
    closed: "Hesabı kapalı",
    due: (date) => `vadesi ${date}`,
    currentDebt: "Güncel borç",
    statement: "Hesap dökümü",
    from: "Başlangıç",
    to: "Bitiş",
    print: "Hesap dökümünü yazdır",
    export: "Excel'e aktar",
    date: "Tarih",
    document: "Belge",
    debit: "Borç",
    credit: "Ödenen",
    balance: "Kalan borç",
    typed: { debit: "Tutar", credit: "Ödenen", balance: "Bakiye" },
    type: "Tür",
    number: "No",
    about: "İlgili kayıt",
    description: "Açıklama",
    supplier: { debit: "Ödenen", credit: "Alacak", balance: "Kalan" },
    statementEmpty: "Bu tarih aralığında hareket yok.",
    statementNone: "Henüz hareket yok.",
    carried: "Önceki dönemden devreden",
    collect: "Tahsil et",
    amount: "Tutar",
    method: "Ödeme türü",
    cash: "Nakit",
    card: "Kart",
    transfer: "Havale",
    amountRequired: "Tahsil edilecek tutarı yazın.",
    collectFailed: "Tahsilat kaydedilemedi",
    collectExcess: (remaining, typed) =>
      `Kalan ${remaining}, siz ${typed} yazdınız.`,
    collectExcessConfirm: "Fazlasını da aldım",
    bank: "Banka",
    bankPlaceholder: "Banka seçin",
    bankRequired: "Paranın geldiği bankayı seçin.",
    payments: "Ödemeler",
    paymentMethodOf: (line) => `${String(line)}. ödemenin şekli`,
    paymentAmountOf: (line) => `${String(line)}. ödemenin tutarı`,
    bankOf: (line) => `${String(line)}. ödemenin bankası`,
    addPayment: "Ödeme ekle",
    removePayment: (line) => `${String(line)}. ödemeyi kaldır`,
    nothingRemains: "Ödenecek tutar kalmadı.",
    total: "Toplam",
    paid: "Ödenen",
    remaining: "Kalan",
    change: "Para üstü",
    overpaid: (amount) =>
      `Ödemeler toplamı ${amount} aşıyor. Tutarı düzeltin; para üstü yalnız nakitten verilir.`,
    debtors: "Borçlular",
    debtorsEmpty: "Borcu olan müşteri yok.",
    oldestDebt: "En eski açık borç",
    dueDate: "Vade",
    overdue: "Gecikme",
    overdueDays: (days) => `${String(days)} gün`,
    selectAll: "Tümünü seç",
    selectRow: (name) => `${name} satırını seç`,
    customer: "Müşteri",
    phone: "Telefon",
    goToCustomer: "Müşteriye git",
  },
};

export type { TemplateLabels };
export { DEFAULT_TEMPLATE_LABELS };
