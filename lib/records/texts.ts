import { createTextsContext } from "@handijitcom/app-kit/react";

/**
 * The words of a record screen. Each sentence that names the record takes its forms from the
 * definition's terms (`product`, `product.acc`, `product.plural` …), so a sector's renaming
 * reaches every line; no Turkish suffix is built at run time.
 */
type RecordTexts = {
  /** The list: its search, views, filters and empty states. */
  list: {
    /** "Yeni ürün" — `one` is the term's lower-case form. */
    create: (one: string) => string;
    searchLabel: string;
    /** "Ürünlerde ara (⌘F)". */
    searchPlaceholder: (shortcut: string) => string;
    view: string;
    live: string;
    trash: string;
    /** "İlk ürünü ekleyin": `acc` is the accusative form ("ürünü"). */
    emptyTitle: (acc: string) => string;
    emptyDescription: (shortcut: string) => string;
    emptyAction: (one: string) => string;
    /** An empty list of records the program opens itself (`canCreate` false). */
    emptyNone: string;
    /** A search or filter that found nothing. */
    noMatch: string;
    noMatchDescription: string;
    clearFilters: string;
    trashEmpty: string;
    trashEmptyDescription: string;
    /** The screen of a user without the record's read permission. */
    noAccess: string;
    noAccessDescription: string;
    filters: string;
    any: string;
    yes: string;
    no: string;
    from: string;
    to: string;
    actions: string;
  };
  /** A cell of a list edited in place (8.20). */
  cells: {
    /** The value was changed elsewhere since the list was read; `value` is what it is now. */
    changed: (value: string) => string;
  };
  form: {
    newTitle: (one: string) => string;
    /** The first tab of a detail with tabs: the record's own fields. */
    details: string;
    save: string;
    saveAndNew: string;
    cancel: string;
    saved: (title: string) => string;
    created: (title: string) => string;
    saveFailed: string;
    /** Above the fields when the save found mistakes: how many and that they are marked. */
    invalid: (count: number) => string;
    required: string;
    /** Once above an editable form's fields when some of them are the program's (read as text). */
    readOnly: string;
    restore: string;
    deletedNotice: string;
    /** Above a final document's fields (a document's `final` field has a value). */
    finalNotice: string;
    choose: string;
    /** 8.21: the closed part of a dialog, with the fields seldom asked. */
    more: string;
    searchChoice: string;
    noChoice: string;
    clear: string;
    conflictTitle: string;
    conflictDescription: string;
    conflictMine: string;
    conflictTheirs: string;
    conflictCompare: string;
    conflictLoadTheirs: string;
    /** 6.0.1: a chosen reference whose name is still being read (its id is never shown). */
    nameLoading: string;
    /** A `ref-list` chip's remove button: "Kaldır: Ankara". */
    removeChoice: (name: string) => string;
    /** A `rows` field's button that adds a row. */
    addRow: string;
    /** A `rows` field's button that removes a row: "2. satırı sil". */
    removeRow: (row: number) => string;
    /** The header of a `rows` field's column of remove buttons (hidden, read aloud). */
    rowActions: string;
    /** A `rows` field's cell as read aloud: "2. satır, Pay". */
    cellLabel: (row: number, column: string) => string;
  };
  validation: {
    required: (label: string) => string;
    tooLong: (label: string, max: number) => string;
    tooSmall: (label: string, min: string) => string;
    tooLarge: (label: string, max: string) => string;
    number: (label: string) => string;
    date: (label: string) => string;
    time: (label: string) => string;
    choice: (label: string) => string;
    email: string;
    phone: string;
    iban: string;
    vkn: string;
    tckn: string;
    /** A `rows` field's refused cell: its row from 1 and the cell's own sentence. */
    rowsCell: (row: number, message: string) => string;
    /** A `rows` field with more rows than it keeps. */
    rowsTooMany: (label: string, max: number) => string;
  };
  remove: {
    action: string;
    /** "Ürün silindi: Çay". */
    done: (one: string, title: string) => string;
    doneMany: (count: string) => string;
    undo: string;
    restored: (title: string) => string;
    restoredMany: (count: string) => string;
    failed: string;
    restoreFailed: string;
    /** Rows left out of a delete because they are final documents. */
    final: (count: string) => string;
  };
  /** A detail's tabs of child records (the definition's `children`). */
  children: {
    /** A child list without rows: "Kalem yok". */
    empty: (label: string) => string;
    /** A new child of the open record. */
    create: string;
    /** A child record whose definition has no `ref` filter on its `via` field. */
    unlisted: string;
  };
  bulk: {
    label: string;
    selected: (count: string) => string;
    update: string;
    updateTitle: (field: string, count: string) => string;
    apply: string;
    cancel: string;
    updated: (count: string) => string;
    skipped: (count: string) => string;
    failed: string;
    print: string;
    remove: string;
    clear: string;
  };
  print: {
    menu: string;
    list: string;
    detail: string;
    selected: (count: string) => string;
    label: string;
    failed: string;
  };
  exporting: {
    menu: string;
    xlsx: string;
    csv: string;
    done: (count: string, fileName: string) => string;
    failed: string;
  };
  importing: {
    action: string;
    title: (many: string) => string;
    fileStep: string;
    fileDescription: string;
    pick: string;
    picked: (fileName: string, rows: string) => string;
    sheet: string;
    sheetHint: (count: string) => string;
    noFile: string;
    mappingStep: string;
    mappingDescription: string;
    column: (field: string) => string;
    unused: string;
    untitled: string;
    example: (value: string) => string;
    missing: (fields: string) => string;
    previewStep: string;
    previewDescription: string;
    /** 8.6: `skip`: the rows left out, when there are any. */
    summary: (create: string, update: string, skip?: string) => string;
    /** 8.6: the rows like a record of the program, like an earlier row, and with a record's key. */
    stored: (count: string) => string;
    repeated: (count: string) => string;
    updated: (count: string) => string;
    alike: string;
    alikeHint: string;
    alikeActions: string;
    marked: (count: string) => string;
    /** What the marked rows are told to do, and what a row will do. */
    give: Readonly<Record<"skip" | "new" | "update", string>>;
    will: Readonly<Record<"skip" | "new" | "update", string>>;
    rowColumn: string;
    inFile: string;
    inProgram: string;
    outcome: string;
    /** "Ali Demir · aynı: Telefon, Ad". */
    like: (name: string, fields: string) => string;
    someRecord: string;
    fileRow: (row: string) => string;
    moreAlike: (count: string) => string;
    keyed: string;
    unchanged: string;
    errors: (count: string) => string;
    /** 8.33: rows that go in only with a yes ("Evet, yine de"). */
    asks: (count: string) => string;
    /** 8.21: rows that go in with a value rounded or left out. */
    warnings: (count: string) => string;
    errorRow: (row: string, field: string | null, message: string) => string;
    moreErrors: (count: string) => string;
    hasErrors: (count: string) => string;
    commit: string;
    done: (create: string, update: string, skip?: string) => string;
    undo: string;
    undone: (count: string) => string;
    /** 8.27.1: `reason` is the engine's own sentence; left out: the row changed since the import. */
    undoSkipped: (count: string, reason?: string) => string;
    failed: string;
  };
  values: {
    empty: string;
    yes: string;
    no: string;
  };
  /** The offer of a half-filled form's draft (`DraftNotice`). */
  drafts: {
    title: string;
    found: (time: string) => string;
    restore: string;
    discard: string;
  };
};

/** The Turkish defaults. */
const RECORD_TEXTS: RecordTexts = {
  list: {
    create: (one) => `Yeni ${one}`,
    searchLabel: "Ara",
    searchPlaceholder: (shortcut) => `Ara (${shortcut})`,
    view: "Görünüm",
    live: "Kayıtlar",
    trash: "Silinenler",
    emptyTitle: (acc) => `İlk ${acc} ekleyin`,
    emptyDescription: (shortcut) =>
      `Kayıt eklemek için ${shortcut} tuşuna basın ya da bir dosyadan içe aktarın.`,
    emptyAction: (one) => `Yeni ${one}`,
    emptyNone: "Henüz kayıt yok",
    noMatch: "Aramaya uyan kayıt yok",
    noMatchDescription: "Başka bir sözcük deneyin ya da süzgeçleri temizleyin.",
    clearFilters: "Süzgeçleri temizle",
    trashEmpty: "Silinen kayıt yok",
    trashEmptyDescription:
      "Sildiğiniz kayıtlar burada durur; buradan geri getirilir.",
    noAccess: "Bu kayıtları görme yetkiniz yok",
    noAccessDescription:
      "Rolünüz bu ekranı açmıyor; yetki için program yöneticinizle görüşün.",
    filters: "Süzgeçler",
    any: "Tümü",
    yes: "Evet",
    no: "Hayır",
    from: "En az",
    to: "En çok",
    actions: "Kayıt işlemleri",
  },
  cells: {
    changed: (value) =>
      `Bu değer siz yazarken değişti (şimdi: ${value}). Sizinki kalsın isterseniz yeniden kaydedin.`,
  },
  form: {
    newTitle: (one) => `Yeni ${one}`,
    details: "Bilgiler",
    save: "Kaydet",
    saveAndNew: "Kaydet ve yeni",
    cancel: "Vazgeç",
    saved: (title) => (title === "" ? "Kaydedildi." : `Kaydedildi: ${title}`),
    created: (title) => (title === "" ? "Eklendi." : `Eklendi: ${title}`),
    saveFailed: "Kaydedilemedi",
    invalid: (count) =>
      count === 1
        ? "Bir alanı düzeltmeniz gerekiyor; alanın altında ne yapılacağı yazıyor."
        : `${String(count)} alanı düzeltmeniz gerekiyor; her alanın altında ne yapılacağı yazıyor.`,
    required: "(zorunlu)",
    readOnly: "Kutu içinde olmayan değerleri program doldurur.",
    restore: "Geri getir",
    deletedNotice:
      "Bu kayıt silindi. Geri getirirseniz kaldığı yerden devam eder.",
    finalNotice:
      "Bu belge kesinleşti; değiştirilemez ve silinemez. Düzeltmek için iptal ya da iade belgesi kesin.",
    choose: "Seçin",
    more: "Diğer bilgiler",
    nameLoading: "Yükleniyor…",
    searchChoice: "Ara",
    noChoice: "Eşleşen kayıt yok",
    clear: "Seçimi kaldır",
    conflictTitle: "Bu kayıt siz düzenlerken değişti",
    conflictDescription:
      "Başka bir pencerede ya da bilgisayarda kaydedildi. Her alanda hangi değerin kalacağını seçip uygulayın.",
    conflictMine: "Sizin değişikliğiniz",
    conflictTheirs: "Kayıttaki son hâli",
    conflictCompare: "Karşılaştır",
    conflictLoadTheirs: "Son hâlini aç",
    removeChoice: (name) => `Kaldır: ${name}`,
    addRow: "Satır ekle",
    removeRow: (row) => `${String(row)}. satırı sil`,
    rowActions: "Satır işlemleri",
    cellLabel: (row, column) => `${String(row)}. satır, ${column}`,
  },
  validation: {
    required: (label) => `${label} boş bırakılamaz; bir değer yazın.`,
    tooLong: (label, max) =>
      `${label} en çok ${String(max)} karakter olabilir; kısaltın.`,
    tooSmall: (label, min) => `${label} en az ${min} olabilir.`,
    tooLarge: (label, max) => `${label} en çok ${max} olabilir.`,
    number: (label) =>
      `${label} bir sayı olmalı; ondalık için virgül kullanın (12,5).`,
    date: (label) => `${label} geçerli bir tarih olmalı (gg.aa.yyyy).`,
    time: (label) => `${label} geçerli bir saat olmalı (14:30).`,
    choice: (label) => `${label} için listeden bir değer seçin.`,
    email: "E-posta adresi ad@alan.com biçiminde olmalı.",
    phone: "Telefon numarası 10 haneli olmalı (0532 123 45 67).",
    iban: "IBAN TR ile başlayan 26 karakter olmalı; harf ve rakamları denetleyin.",
    vkn: "Vergi kimlik numarası 10 haneli olmalı; rakamları denetleyin.",
    tckn: "T.C. kimlik numarası 11 haneli olmalı; rakamları denetleyin.",
    rowsCell: (row, message) => `${String(row)}. satır: ${message}`,
    rowsTooMany: (label, max) =>
      `${label} en çok ${String(max)} satır olabilir; fazlasını silin.`,
  },
  remove: {
    action: "Sil",
    done: (one, title) =>
      title === "" ? `${one} silindi` : `${one} silindi: ${title}`,
    doneMany: (count) => `${count} kayıt silindi`,
    undo: "Geri al",
    restored: (title) =>
      title === "" ? "Geri getirildi." : `Geri getirildi: ${title}`,
    restoredMany: (count) => `${count} kayıt geri getirildi`,
    failed: "Silinemedi",
    restoreFailed: "Geri getirilemedi",
    final: (count) =>
      count === "1"
        ? "Kesinleşmiş belge silinemez; iptal ya da iade belgesi kesin."
        : `${count} kesinleşmiş belge silinemez; iptal ya da iade belgesi kesin.`,
  },
  children: {
    empty: (label) => `${label} yok`,
    create: "Ekle",
    unlisted:
      "Bu alt kayıtlar listelenemiyor: tanımında bağ alanına bir ref süzgeci yok.",
  },
  bulk: {
    label: "Seçili kayıtlar",
    selected: (count) => `${count} kayıt seçili`,
    update: "Alanı güncelle",
    updateTitle: (field, count) => `${count} kaydın ${field} alanı`,
    apply: "Uygula",
    cancel: "Vazgeç",
    updated: (count) => `${count} kayıt güncellendi`,
    skipped: (count) =>
      `${count} kayıt değiştirilemedi; nedenleri kayıtların yanında yazıyor.`,
    failed: "Toplu güncelleme yapılamadı",
    print: "Yazdır",
    remove: "Sil",
    clear: "Seçimi kaldır",
  },
  print: {
    menu: "Yazdır",
    list: "Listeyi yazdır",
    detail: "Kaydı yazdır",
    selected: (count) => `Seçili ${count} kaydı yazdır`,
    label: "Etiket yazdır",
    failed: "Yazdırılamadı",
  },
  exporting: {
    menu: "Dışa aktar",
    xlsx: "Excel dosyası (.xlsx)",
    csv: "CSV dosyası (.csv)",
    done: (count, fileName) => `${count} kayıt dışa aktarıldı: ${fileName}`,
    failed: "Dışa aktarılamadı",
  },
  importing: {
    action: "İçe aktar",
    title: (many) => `${many} içe aktar`,
    fileStep: "Dosya",
    fileDescription:
      "Excel (.xlsx) ya da CSV dosyası seçin. İlk satır sütun başlıkları olmalı.",
    pick: "Dosya seç",
    picked: (fileName, rows) => `${fileName} · ${rows} satır`,
    sheet: "Sayfa",
    sheetHint: (count) =>
      `Dosyada ${count} dolu sayfa var. Aktarılacak kayıtların olduğu sayfayı seçin.`,
    noFile: "Devam etmek için bir dosya seçin.",
    mappingStep: "Sütunlar",
    mappingDescription:
      "Her alanın dosyadaki sütununu seçin. Benzer başlıklar kendiliğinden eşlendi.",
    column: (field) => `${field} sütunu`,
    unused: "Kullanma",
    untitled: "(başlıksız)",
    example: (value) => `Örnek: ${value}`,
    missing: (fields) => `Zorunlu alanlar için sütun seçin: ${fields}.`,
    previewStep: "Ön izleme",
    previewDescription:
      "Henüz hiçbir şey yazılmadı. Sayıları denetleyin, sonra içe aktarın.",
    summary: (create, update, skip) =>
      skip === undefined
        ? `${create} yeni kayıt eklenecek, ${update} kayıt güncellenecek.`
        : `${create} yeni kayıt eklenecek, ${update} kayıt güncellenecek, ${skip} satır atlanacak.`,
    stored: (count) => `${count} satır zaten var`,
    repeated: (count) => `${count} satır dosyada tekrar ediyor`,
    updated: (count) => `${count} satır var olan kaydı günceller`,
    alike: "Var olan ve tekrar eden satırlar",
    alikeHint:
      "Zaten var olanlar atlanır. Başka türlü istediğiniz satırları işaretleyip ne olacağını seçin. Güncellemede dosyadaki sütunlar kaydın üzerine yazılır; boş hücre o alanı boşaltır.",
    alikeActions: "İşaretli satırlar",
    marked: (count) => `${count} satır işaretli`,
    give: { skip: "Atla", new: "Yine de ekle", update: "Güncelle" },
    will: { skip: "Atlanacak", new: "Eklenecek", update: "Güncellenecek" },
    rowColumn: "Satır",
    inFile: "Dosyadaki",
    inProgram: "Benzediği kayıt",
    outcome: "Yapılacak",
    like: (name, fields) => `${name} · aynı: ${fields}`,
    someRecord: "Programdaki bir kayıt",
    fileRow: (row) => `Dosyanın ${row}. satırı`,
    moreAlike: (count) => `ve ${count} kayıt daha`,
    keyed: "Programdaki kaydı günceller",
    unchanged: "Aynısı programda var, değişiklik yok",
    errors: (count) => `${count} satırda sorun var`,
    asks: (count) => `${count} satır için onayınız sorulacak`,
    warnings: (count) =>
      `${count} satırda bir değer dosyadakinden farklı alınacak`,
    errorRow: (row, field, message) =>
      field === null
        ? `Satır ${row}: ${message}`
        : `Satır ${row}, ${field}: ${message}`,
    moreErrors: (count) => `ve ${count} satır daha`,
    hasErrors: (count) =>
      `Dosyada ${count} hatalı satır var; bunlar düzelmeden hiçbir satır eklenmez. Dosyayı düzeltip yeniden seçin.`,
    commit: "İçe aktar",
    done: (create, update, skip) =>
      skip === undefined
        ? `İçe aktarıldı: ${create} yeni, ${update} güncellenen kayıt`
        : `İçe aktarıldı: ${create} yeni, ${update} güncellenen kayıt; ${skip} satır atlandı`,
    undo: "Geri al",
    undone: (count) => `İçe aktarma geri alındı: ${count} kayıt`,
    undoSkipped: (count, reason) =>
      reason === undefined
        ? `${count} kayıt sonradan değiştiği için geri alınmadı.`
        : `${count} kayıt geri alınmadı: ${reason}`,
    failed: "İçe aktarılamadı",
  },
  values: {
    empty: "–",
    yes: "Evet",
    no: "Hayır",
  },
  drafts: {
    title: "Yarım kalan taslak",
    found: (time) =>
      `Bu form ${time} tarihinde kaydedilmeden kapandı; yazdıklarınız taslak olarak duruyor.`,
    restore: "Taslağı geri yükle",
    discard: "Taslağı sil",
  },
};

const { TextsProvider: RecordTextsProvider, useTexts: useRecordTexts } =
  createTextsContext(RECORD_TEXTS, { name: "RecordTexts" });

export type { RecordTexts };
export { RECORD_TEXTS, RecordTextsProvider, useRecordTexts };
