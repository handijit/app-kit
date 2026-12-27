/**
 * The words of the kit's ready screens, behaviours and screen patterns. Part of
 * `AppKitLabels`; a program overrides any of them through `AppKitProvider`'s `labels`.
 */
type FeatureLabels = {
  /** The scheduler in the system tray (`bindSchedulerTray`, `/main`). */
  scheduler: {
    trayHeading: string;
    never: string;
    running: string;
    disabled: string;
    lastOk: (time: string) => string;
    lastFailed: (time: string) => string;
    runNow: string;
    /** The tray's tooltip: what keeps running while the window is closed. */
    tooltip: (program: string, jobs: number) => string;
    tooltipRunning: (program: string, job: string) => string;
  };
  /** The company picker and Settings › Companies (one company, one data file). */
  companies: {
    picker: string;
    manage: string;
    create: string;
    createTitle: string;
    name: string;
    rename: string;
    renameTitle: string;
    archive: string;
    unarchive: string;
    open: string;
    current: string;
    archived: string;
    title: string;
    description: string;
    currentCannotArchive: string;
    lastOpened: (day: string) => string;
    neverOpened: string;
    empty: string;
  };
  /** The Trash (data contract §9.1). */
  trash: {
    title: string;
    description: string;
    kind: string;
    record: string;
    deletedAt: string;
    deletedBy: string;
    all: string;
    restore: string;
    restoreSelected: (count: string) => string;
    restored: (count: string) => string;
    empty: string;
    emptyDescription: string;
  };
  /** Undo (data contract §9.3). */
  undo: {
    action: (step: string) => string;
    nothing: string;
    done: (step: string) => string;
    failed: string;
  };
  /** The keyboard map. */
  keymap: {
    title: string;
    global: string;
    search: string;
    empty: string;
    conflict: (others: string) => string;
    reserved: (what: string) => string;
  };
  /** The diagnostics bundle. */
  diagnostics: {
    title: string;
    description: string;
    create: string;
    created: string;
    includes: string;
    excludes: string;
    included: readonly string[];
    excluded: readonly string[];
  };
  /** The Help screen. */
  help: {
    title: string;
    guides: string;
    shortcuts: string;
    support: string;
    version: (version: string) => string;
    startTour: string;
    email: string;
    phone: string;
    hours: string;
  };
  /** The first start. */
  firstRun: {
    welcome: (program: string) => string;
    description: string;
    skip: string;
  };
  /** Every pattern's four states. */
  states: {
    loading: string;
    /** 8.26: why a form does not save yet: what it reads is on its way. */
    reading: string;
    failed: string;
    retry: string;
    empty: string;
  };
  wizard: {
    steps: string;
    next: string;
    back: string;
    finish: string;
    cancel: string;
    step: (index: string, count: string) => string;
    /** The wizard's foot: the name of the step after this one (2.0). */
    nextStep: (name: string) => string;
    optional: string;
    /** A new record's closed section (8.21). */
    more: string;
  };
  dashboard: { label: string; refresh: string };
  /** Records that look like the one being written (7.2). */
  duplicates: { title: string; use: string; useOf: (name: string) => string };
  /** A signature drawn on the screen (7.2). */
  signature: { label: string; hint: string; clear: string; undo: string };
  calendar: {
    today: string;
    /** Why "Bugün" waits: today's range is on screen (2.1). */
    todayShown: string;
    previous: string;
    next: string;
    view: string;
    day: string;
    week: string;
    twoWeeks: string;
    month: string;
    pool: string;
    poolHint: string;
    empty: string;
  };
  kanban: {
    instructions: string;
    pickedUp: (card: string, column: string) => string;
    moved: (card: string, column: string, position: string) => string;
    dropped: (card: string, column: string) => string;
    cancelled: (card: string) => string;
    refused: (card: string, reason: string) => string;
    limit: (count: string, limit: string) => string;
    overLimit: string;
    empty: string;
  };
  sales: {
    scan: string;
    lines: string;
    product: string;
    quantity: string;
    price: string;
    total: string;
    increase: string;
    decrease: string;
    remove: string;
    empty: string;
    emptyDescription: string;
    notFound: (text: string) => string;
    clear: string;
    clearConfirm: string;
    payments: string;
    totals: string;
  };
  document: {
    lines: string;
    noLines: string;
    addLine: string;
    removeLine: string;
    totals: string;
    final: string;
    actions: string;
  };
  listDetail: {
    detail: string;
    noSelection: string;
    create: string;
  };
  grid: {
    instructions: string;
    invalid: (column: string, message: string) => string;
    pasted: (count: string) => string;
    /** The lines of a paste that found no row. */
    notPasted: (count: string) => string;
    rowHeader: string;
  };
  returnEntry: {
    queue: string;
    progress: (done: string, total: string) => string;
    save: string;
    skip: string;
    previous: string;
    next: string;
    pending: string;
    done: string;
    skipped: string;
    failed: string;
    allDone: string;
  };
  comparison: {
    field: string;
    onlyDifferences: string;
    different: string;
    take: (side: string) => string;
    takeAll: (side: string) => string;
    apply: string;
    media: string;
  };
};

const DEFAULT_FEATURE_LABELS: FeatureLabels = {
  scheduler: {
    trayHeading: "Arka plan işleri",
    never: "henüz çalışmadı",
    running: "çalışıyor",
    disabled: "kapalı",
    lastOk: (time) => `son: ${time}`,
    lastFailed: (time) => `son deneme ${time}, olmadı`,
    runNow: "Şimdi çalıştır",
    tooltip: (program, jobs) =>
      jobs === 0
        ? program
        : `${program} — pencere kapalıyken ${String(jobs)} iş sürüyor`,
    tooltipRunning: (program, job) => `${program} — çalışıyor: ${job}`,
  },
  companies: {
    picker: "Firma",
    manage: "Firmaları yönet",
    create: "Yeni firma",
    createTitle: "Yeni firma",
    name: "Firma adı",
    rename: "Adını değiştir",
    renameTitle: "Firmanın adını değiştir",
    archive: "Arşivle",
    unarchive: "Arşivden çıkar",
    open: "Bu firmaya geç",
    current: "Açık",
    archived: "Arşivde",
    title: "Firmalar",
    description:
      "Her firma ayrı bir veri dosyasıdır; kayıtları birbirine karışmaz. Arşivlenen firma seçicide görünmez, dosyası silinmez.",
    currentCannotArchive:
      "Açık olan firma arşivlenemez; önce başka bir firmaya geçin.",
    lastOpened: (day) => `Son açılış ${day}`,
    neverOpened: "Hiç açılmadı",
    empty: "Henüz firma yok",
  },
  trash: {
    title: "Çöp kutusu",
    description:
      "Silinen kayıtlar burada durur; geri getirilen kayıt kaldığı yerden devam eder.",
    kind: "Tür",
    record: "Kayıt",
    deletedAt: "Silinme",
    deletedBy: "Silen",
    all: "Tümü",
    restore: "Geri getir",
    restoreSelected: (count) => `${count} kaydı geri getir`,
    restored: (count) => `${count} kayıt geri getirildi`,
    empty: "Çöp kutusu boş",
    emptyDescription: "Silinen kayıtlar burada görünür ve geri getirilebilir.",
  },
  undo: {
    action: (step) => `Geri al: ${step}`,
    nothing: "Geri alınacak işlem yok",
    done: (step) => `Geri alındı: ${step}`,
    failed: "Geri alınamadı",
  },
  keymap: {
    title: "Klavye kısayolları",
    global: "Her ekranda",
    search: "Kısayol ara",
    empty: "Eşleşen kısayol yok",
    conflict: (others) => `Aynı tuş: ${others}`,
    reserved: (what) => `Sistemin kısayoluyla çakışıyor (${what})`,
  },
  diagnostics: {
    title: "Tanılama paketi",
    description:
      "Destek ekibine gönderebileceğiniz bir dosya: programın sürümü, bilgisayarın türü ve son günlük satırları. Kişisel bilgiler çıkarılır.",
    create: "Tanılama paketi oluştur",
    created: "Tanılama paketi kaydedildi",
    includes: "Pakette olanlar",
    excludes: "Pakette olmayanlar",
    included: [
      "Program ve sürümü",
      "İşletim sistemi ve bilgisayar türü",
      "Son günlük satırları (karartılmış)",
      "Ayarların özeti",
    ],
    excluded: [
      "Kayıtlarınız ve veri dosyası",
      "Parolalar, anahtarlar ve bağlantı bilgileri",
      "Telefon, e-posta, T.C. kimlik ve IBAN numaraları",
    ],
  },
  help: {
    title: "Yardım",
    guides: "Kılavuzlar",
    shortcuts: "Klavye kısayolları",
    support: "Destek",
    version: (version) => `Sürüm ${version}`,
    startTour: "Tanıtım turunu başlat",
    email: "E-posta",
    phone: "Telefon",
    hours: "Çalışma saatleri",
  },
  firstRun: {
    welcome: (program) => `${program} kurulumu`,
    description:
      "Birkaç adımda programı işletmenize göre ayarlayın. Her ayar sonradan Ayarlar'dan değişir.",
    skip: "Şimdilik geç",
  },
  states: {
    loading: "Yükleniyor",
    reading: "Bilgiler okunuyor.",
    failed: "Yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin.",
    retry: "Yeniden dene",
    empty: "Kayıt yok",
  },
  wizard: {
    steps: "Adımlar",
    next: "İleri",
    back: "Geri",
    finish: "Bitir",
    cancel: "Vazgeç",
    step: (index, count) => `Adım ${index} / ${count}`,
    nextStep: (name) => `Sonraki adım: ${name}`,
    optional: "isteğe bağlı",
    more: "Diğer bilgiler",
  },
  dashboard: { label: "Pano", refresh: "Yenile" },
  duplicates: {
    title: "Bu bilgilerle bir kayıt var",
    use: "Bunu kullan",
    useOf: (name) => `Bunu kullan: ${name}`,
  },
  signature: {
    label: "İmza",
    hint: "Fare, kalem ya da parmakla imzalayın.",
    clear: "Temizle",
    undo: "Geri al",
  },
  calendar: {
    today: "Bugün",
    todayShown: "Bugün gösteriliyor",
    previous: "Önceki",
    next: "Sonraki",
    view: "Görünüm",
    day: "Gün",
    week: "Hafta",
    twoWeeks: "2 hafta",
    month: "Ay",
    pool: "Atanmamış işler",
    poolHint: "Bir işi takvimde boş bir yere sürükleyin.",
    empty: "Bu aralıkta kayıt yok",
  },
  kanban: {
    instructions:
      "Kaydı taşımak için Boşluk'a basın, oklarla yerini seçin, yeniden Boşluk'la bırakın; Esc vazgeçer.",
    pickedUp: (card, column) => `${card} alındı, ${column} sütununda`,
    moved: (card, column, position) => `${card}: ${column}, ${position}. sıra`,
    dropped: (card, column) => `${card} ${column} sütununa bırakıldı`,
    cancelled: (card) => `${card} yerinde bırakıldı`,
    refused: (card, reason) => `${card} taşınamadı: ${reason}`,
    limit: (count, limit) => `${count} / ${limit}`,
    overLimit: "sınır aşıldı",
    empty: "Bu aşamada kayıt yok",
  },
  sales: {
    scan: "Barkod okutun ya da ürün arayın",
    lines: "Satış satırları",
    product: "Ürün",
    quantity: "Miktar",
    price: "Fiyat",
    total: "Tutar",
    increase: "Bir artır",
    decrease: "Bir azalt",
    remove: "Satırı sil",
    empty: "Satış boş",
    emptyDescription:
      "Ürünün barkodunu okutun ya da adını yazıp Enter'a basın.",
    notFound: (text) => `"${text}" bulunamadı`,
    clear: "Satışı temizle",
    clearConfirm: "Satıştaki bütün satırlar silinsin mi?",
    payments: "Ödeme",
    totals: "Toplamlar",
  },
  document: {
    lines: "Satırlar",
    noLines: "Henüz satır yok.",
    addLine: "Satır ekle",
    removeLine: "Satırı sil",
    totals: "Toplamlar",
    final:
      "Bu belge kesinleşti; değiştirilemez. Düzeltmek için iptal ya da iade belgesi kesin.",
    actions: "Belge eylemleri",
  },
  listDetail: {
    detail: "Ayrıntı",
    noSelection: "Ayrıntısını görmek için listeden bir kayıt seçin.",
    create: "Yeni",
  },
  grid: {
    instructions:
      "Hücreye yazın; Enter kaydeder ve alt satıra geçer, Tab yandakine, Esc vazgeçer, Ctrl+D üstteki hücreyi alır. Excel'den yapıştırabilirsiniz.",
    invalid: (column, message) => `${column}: ${message}`,
    pasted: (count) => `${count} hücre yapıştırıldı`,
    notPasted: (count) =>
      `Son ${count} satır yapıştırılmadı: tabloda o kadar satır yok.`,
    rowHeader: "Satır",
  },
  returnEntry: {
    queue: "Sıradakiler",
    progress: (done, total) => `${done} / ${total} girildi`,
    save: "Kaydet, sonrakine geç",
    skip: "Atla",
    previous: "Önceki",
    next: "Sonraki",
    pending: "Bekliyor",
    done: "Girildi",
    skipped: "Atlandı",
    failed: "Kaydedilemedi",
    allDone: "Bütün satırlar girildi",
  },
  comparison: {
    field: "Alan",
    onlyDifferences: "Yalnız farklar",
    different: "farklı",
    take: (side) => `${side} sürümünü al`,
    takeAll: (side) => `Tümünde ${side}`,
    apply: "Seçimi uygula",
    media: "Görseller",
  },
};

export type { FeatureLabels };
export { DEFAULT_FEATURE_LABELS };
