import { isFieldVisible } from "@handijitcom/engine-kit";
import { describe, expect, test } from "vitest";

import { findShortcutConflicts } from "../../lib/index";
import {
  displayValue,
  fieldProblem,
  isRefusal,
  RECORD_KEYS,
  RECORD_TEXTS,
  RecordRefusal,
  recordTerms,
  rowOf,
  titleOf,
  valuesToSave,
} from "../../lib/records";
import {
  formatNumber,
  fromLocalInput,
  initialValues,
  isAsked,
  isEmpty,
  sameValues,
  toLocalInput,
  valuesOf,
} from "../../lib/records/fields/values";
import { PRODUCT, product, term } from "./support/products";

const F = PRODUCT.fields;
const V = RECORD_TEXTS.validation;
const terms = recordTerms(PRODUCT, term);
const show = (key: keyof typeof F, value: unknown, display?: unknown): string =>
  displayValue(F[key], value, RECORD_TEXTS.values, terms.label, display);

test("isAsked answers as engine-kit's isFieldVisible does", () => {
  for (const is of [true, false, "a", ["a", "b"]])
    for (const x of [undefined, null, true, false, "a", "b", "c"]) {
      const field = { visibleWhen: { field: "x", is } };
      expect(isAsked(field, { x })).toBe(isFieldVisible(field, { x }));
    }
  expect(isAsked({}, {})).toBe(isFieldVisible({}, {}));
});

describe("recordTerms", () => {
  test("should read the record's names from the sector's terms", () => {
    expect(terms).toMatchObject({
      one: "Ürün",
      oneLower: "ürün",
      many: "Ürünler",
      acc: "ürünü",
    });
    expect(terms.label({ term: "product.name" })).toBe("Ürün adı");
    expect(terms.label("Satış fiyatı")).toBe("Satış fiyatı");
    // A word inside a sentence, as a field's label, its help and an option write it.
    expect(terms.label("{term:product} başına")).toBe("Ürün başına");
    expect(terms.label("Her {lower:product.acc} say")).toBe("Her ürünü say");
    expect(terms.label("{term:lesson} başına")).toBe("lesson başına");
  });

  test("should show the keys and the plain 'kaydı' without terms", () => {
    const bare = recordTerms(PRODUCT);
    expect(bare).toMatchObject({
      one: "product",
      many: "product.plural",
      acc: "kaydı",
    });
    expect(bare.label({ term: "category.food" })).toBe("category.food");
    // Turkish lower case: "I" is "ı".
    expect(recordTerms({ terms: { one: "IŞIK", many: "x" } }).oneLower).toBe(
      "ışık"
    );
  });
});

describe("displayValue", () => {
  test("should write each kind as a person reads it, in Turkish formats", () => {
    expect(show("price", 12_550)).toBe("125,50 TL");
    expect(show("stock", 125_000)).toBe("12,5");
    expect(show("vat", 2_000)).toBe("%20");
    expect(show("shelf", 1_234)).toBe("1.234");
    expect(show("active", true)).toBe("Evet");
    expect(show("active", false)).toBe("Hayır");
    expect(show("arrived", "2026-11-14")).toBe("14.11.2026");
    expect(show("checked_at", "2026-11-14T06:30:00.000Z")).toBe(
      "14.11.2026 09:30"
    );
    expect(show("category", "drink")).toBe("İçecek");
    expect(show("category", "food")).toBe("Yiyecek");
    expect(show("category", "gone")).toBe("gone");
    expect(show("supplier", "s1", "Rize Çay A.Ş.")).toBe("Rize Çay A.Ş.");
    expect(show("supplier", "s1")).toBe("s1");
    expect(show("supplier", "s1", "")).toBe("s1");
    expect(show("supplier", "s1", 5)).toBe("s1");
    expect(show("phone", "+905321234567")).toBe("0532 123 45 67");
    expect(show("phone", "12")).toBe("12");
    expect(show("iban", "TR330006100519786457841326")).toBe(
      "TR33 0006 1005 1978 6457 8413 26"
    );
    expect(show("iban", "TR1")).toBe("TR1");
    expect(show("name", "Çay")).toBe("Çay");
    expect(show("opens", "09:30")).toBe("09:30");
  });

  test("should write an empty value as a dash and a wrong type as it is", () => {
    expect(show("name", null)).toBe("–");
    expect(show("name", undefined)).toBe("–");
    expect(show("name", "  ")).toBe("–");
    expect(show("price", "12")).toBe("12");
    expect(show("arrived", "dün")).toBe("dün");
    expect(show("arrived", 5)).toBe("5");
    expect(show("checked_at", "dün")).toBe("dün");
    expect(show("checked_at", 5)).toBe("5");
  });

  test("should write a number at each scale, and a plain integer without one", () => {
    expect(formatNumber("rate6", 1_500_000)).toBe("1,5");
    expect(formatNumber("price4", 12_345)).toBe("1,2345 TL");
    expect(formatNumber("price4", 34_000_000)).toBe("3.400,00 TL");
    expect(formatNumber("ppm", 17_925)).toBe("%1,7925");
    expect(formatNumber("kurus", 100)).toBe("1,00 TL");
    expect(formatNumber(null, 1_000)).toBe("1.000");
  });
});

describe("fieldProblem", () => {
  const problem = (
    key: keyof typeof F,
    value: unknown,
    label = "Alan"
  ): string | null => fieldProblem(F[key], label, value, V);

  test("should name a required field left empty and say what to do", () => {
    expect(problem("name", null, "Ürün adı")).toBe(V.required("Ürün adı"));
    expect(problem("name", "   ", "Ürün adı")).toBe(V.required("Ürün adı"));
    expect(problem("code", null)).toBeNull();
    // A switch is never "empty": off is a value.
    expect(problem("active", false)).toBeNull();
    expect(
      fieldProblem(
        { kind: "boolean", label: "B", required: true },
        "B",
        false,
        V
      )
    ).toBeNull();
  });

  test("should check text length, number bounds and type, and each checked kind", () => {
    expect(problem("name", "x".repeat(61), "Ürün adı")).toBe(
      V.tooLong("Ürün adı", 60)
    );
    expect(problem("name", 5)).toBe(V.required("Alan"));
    expect(problem("name", "Çay")).toBeNull();
    expect(problem("price", -1, "Fiyat")).toBe(V.tooSmall("Fiyat", "0,00 TL"));
    expect(problem("stock", -10_000, "Stok")).toBe(V.tooSmall("Stok", "0"));
    expect(problem("shelf", 0, "Raf")).toBe(V.tooSmall("Raf", "1"));
    expect(problem("shelf", 100, "Raf")).toBe(V.tooLarge("Raf", "99"));
    expect(problem("shelf", 1.5, "Raf")).toBe(V.number("Raf"));
    expect(problem("price", "12")).toBe(V.number("Alan"));
    expect(problem("price", 100)).toBeNull();
    expect(problem("arrived", "2026-02-30", "Geliş")).toBe(V.date("Geliş"));
    expect(problem("arrived", 5, "Geliş")).toBe(V.date("Geliş"));
    expect(problem("arrived", "2026-02-28")).toBeNull();
    expect(problem("checked_at", "yesterday", "Sayım")).toBe(V.date("Sayım"));
    expect(problem("checked_at", 5, "Sayım")).toBe(V.date("Sayım"));
    expect(problem("checked_at", "2026-11-14T06:30:00.000Z")).toBeNull();
    expect(problem("opens", "25:00", "Açılış")).toBe(V.time("Açılış"));
    expect(problem("opens", "09:30")).toBeNull();
    expect(problem("category", "toy", "Kategori")).toBe(V.choice("Kategori"));
    expect(problem("category", "food")).toBeNull();
    expect(problem("email", "ayse@")).toBe(V.email);
    expect(problem("email", 5)).toBe(V.email);
    expect(problem("email", " ayse@ornek.com ")).toBeNull();
    expect(problem("phone", "123")).toBe(V.phone);
    expect(problem("phone", "0532 123 45 67")).toBeNull();
    expect(problem("iban", "TR00")).toBe(V.iban);
    expect(problem("iban", "TR33 0006 1005 1978 6457 8413 26")).toBeNull();
    expect(problem("vkn", "1234567891")).toBe(V.vkn);
    expect(problem("vkn", "1234567890")).toBeNull();
    expect(problem("tckn", "12345678901")).toBe(V.tckn);
    expect(problem("tckn", "10000000146")).toBeNull();
    expect(problem("supplier", "s1")).toBeNull();
    expect(problem("active", true)).toBeNull();
  });

  test("should check a code field as text, and a number with a ceiling or none", () => {
    expect(problem("code", "x".repeat(21), "Kod")).toBe(V.tooLong("Kod", 20));
    expect(problem("code", "U1")).toBeNull();
    expect(
      fieldProblem({ kind: "code", label: "K" }, "K", "x".repeat(500), V)
    ).toBeNull();
    expect(
      fieldProblem(
        { kind: "number", scale: "kurus", label: "T", max: 1_000 },
        "Tutar",
        1_001,
        V
      )
    ).toBe(V.tooLarge("Tutar", "10,00 TL"));
    expect(
      fieldProblem({ kind: "integer", label: "A", min: -5 }, "Adet", -5, V)
    ).toBeNull();
  });
});

describe("the form's values", () => {
  test("should open a new form with each default, a switch off, the rest empty", () => {
    const values = initialValues(PRODUCT);
    expect(values.active).toBe(true);
    expect(values.name).toBeNull();
    expect(
      initialValues({
        ...PRODUCT,
        fields: { flag: { kind: "boolean", label: "B" } },
      })
    ).toEqual({ flag: false });
  });

  test("should take a row's fields only, and compare value by value", () => {
    const values = valuesOf(PRODUCT, product("p1", { name: "Çay", price: 5 }));
    expect(Object.keys(values).sort()).toEqual(Object.keys(F).sort());
    expect(valuesOf(PRODUCT, {}).name).toBeNull();
    // A phone kept in E.164 shows as people write it ; a stray value as it is.
    expect(
      valuesOf(PRODUCT, product("p1", { phone: "+905329000000" })).phone
    ).toBe("0532 900 00 00");
    expect(valuesOf(PRODUCT, product("p1", { phone: "12" })).phone).toBe("12");
    expect(sameValues(values, { ...values })).toBe(true);
    expect(sameValues(values, { ...values, price: 6 })).toBe(false);
    expect(sameValues({ a: null }, {})).toBe(true);
    expect(sameValues({}, { a: null })).toBe(true);
    expect(isEmpty(undefined)).toBe(true);
    expect(isEmpty(0)).toBe(false);
  });

  test("should save values as main stores them, read-only fields left out", () => {
    expect(
      valuesToSave(PRODUCT, {
        name: "  Çay  ",
        code: "",
        phone: "0532 123 45 67",
        iban: "tr33 0006 1005 1978 6457 8413 26",
        email: " Ayse@Ornek.COM ",
        price: 100,
        active: false,
        created_by: "Ayşe",
        vkn: "123",
      })
    ).toEqual({
      name: "Çay",
      code: null,
      price: 100,
      stock: null,
      shelf: null,
      vat: null,
      category: null,
      active: false,
      supplier: null,
      phone: "+905321234567",
      email: "ayse@ornek.com",
      iban: "TR330006100519786457841326",
      vkn: "123",
      tckn: null,
      arrived: null,
      checked_at: null,
      opens: null,
      note: null,
    });
    expect(valuesToSave(PRODUCT, { phone: "12", iban: "x" })).toMatchObject({
      phone: "12",
      iban: "x",
    });
    expect("created_by" in valuesToSave(PRODUCT, { created_by: "x" })).toBe(
      false
    );
  });

  test("should carry an instant to and from the Istanbul wall clock of a date-time input", () => {
    expect(toLocalInput("2026-11-14T06:30:00.000Z")).toBe("2026-11-14T09:30");
    expect(toLocalInput(null)).toBe("");
    expect(toLocalInput("dün")).toBe("");
    expect(fromLocalInput("2026-11-14T09:30")).toBe("2026-11-14T06:30:00.000Z");
    expect(fromLocalInput("")).toBeNull();
  });
});

describe("answers and titles", () => {
  test("should give the row, or throw main's refusal with its code and fields", () => {
    const row = product("p1", { name: "Çay" });
    expect(rowOf({ ok: true, row })).toBe(row);
    let thrown: unknown;
    try {
      rowOf({
        ok: false,
        code: "VERSION_CONFLICT",
        message: "Değişti.",
        fields: [{ field: "name", message: "x" }],
        details: {},
      });
    } catch (cause) {
      thrown = cause;
    }
    expect(thrown).toBeInstanceOf(RecordRefusal);
    expect((thrown as Error).message).toBe("Değişti.");
    expect((thrown as Error).name).toBe("RecordRefusal");
    expect(isRefusal(thrown, "VERSION_CONFLICT")).toBe(true);
    expect(isRefusal(thrown, "NOT_FOUND")).toBe(false);
    expect(isRefusal(thrown)).toBe(true);
    expect(isRefusal(new Error("x"))).toBe(false);
    expect((thrown as RecordRefusal).fields).toEqual([
      { field: "name", message: "x" },
    ]);
    expect((thrown as RecordRefusal).code).toBe("VERSION_CONFLICT");
  });

  test("should read a record's title from its title field, empty when unreadable", () => {
    expect(titleOf(PRODUCT, { name: "Çay" })).toBe("Çay");
    expect(titleOf({ title: "code" }, { code: 12 })).toBe("12");
    expect(titleOf(PRODUCT, { name: null })).toBe("");
    expect(titleOf(PRODUCT, { name: true })).toBe("");
  });

  // Guard: a treatment plan's line is named by its service, and "Eklendi: 01a2bd49-…" was said.
  test("should name a record by its reference's name, and never by an id", () => {
    const line = {
      title: "service",
      fields: {
        service: {
          kind: "ref",
          label: "Hizmet",
          record: "service",
          display: "name",
        },
      },
    } as const;
    const row = { id: "r1", service: "01a2bd49-0000" };
    expect(titleOf(line, row)).toBe("");
    expect(titleOf(line, { ...row, service__display: "Dolgu" })).toBe("Dolgu");
    expect(titleOf(line, row, () => "Kanal tedavisi")).toBe("Kanal tedavisi");
    expect(titleOf(line, row, () => undefined)).toBe("");
    expect(titleOf({ title: "id" }, row)).toBe("");
    const { form, remove } = RECORD_TEXTS;
    expect([
      form.created(""),
      form.saved(""),
      remove.restored(""),
      remove.done("Kalem", ""),
    ]).toEqual(["Eklendi.", "Kaydedildi.", "Geri getirildi.", "Kalem silindi"]);
  });
});

describe("RECORD_KEYS", () => {
  test("should have unique ids and no conflict on any platform", () => {
    expect(RECORD_KEYS.map((key) => key.shortcut)).toEqual([
      "Mod+N",
      "Mod+S",
      "Mod+Shift+S",
      "Mod+F",
      "Delete",
      "Mod+P",
      "Mod+Shift+E",
      "Mod+O",
    ]);
    expect(new Set(RECORD_KEYS.map((key) => key.id)).size).toBe(
      RECORD_KEYS.length
    );
    expect(RECORD_KEYS.every((key) => key.scope === "records")).toBe(true);
    for (const platform of ["mac", "windows", "other"] as const)
      expect(findShortcutConflicts(RECORD_KEYS, platform), platform).toEqual(
        []
      );
  });
});

describe("RECORD_TEXTS", () => {
  test("should write every sentence that takes a value", () => {
    const L = RECORD_TEXTS;
    expect(L.list.create("ürün")).toBe("Yeni ürün");
    expect(L.list.searchPlaceholder("Ctrl+F")).toBe("Ara (Ctrl+F)");
    expect(L.list.emptyTitle("ürünü")).toBe("İlk ürünü ekleyin");
    expect(L.list.emptyDescription("Ctrl+N")).toContain("Ctrl+N");
    expect(L.list.emptyAction("ürün")).toBe("Yeni ürün");
    expect(L.form.newTitle("ürün")).toBe("Yeni ürün");
    expect(L.form.saved("Çay")).toBe("Kaydedildi: Çay");
    expect(L.form.created("Çay")).toBe("Eklendi: Çay");
    // Guard: a record without a title was "Eklendi: " with nothing after the colon.
    expect(L.form.saved("")).toBe("Kaydedildi.");
    expect(L.form.created("")).toBe("Eklendi.");
    expect(L.form.invalid(1)).toMatch(/^Bir alanı/);
    expect(L.form.invalid(3)).toMatch(/^3 alanı/);
    expect(V.required("Ad")).toBe("Ad boş bırakılamaz; bir değer yazın.");
    expect(V.tooLong("Ad", 5)).toContain("en çok 5 karakter");
    expect(V.tooSmall("Raf", "1")).toBe("Raf en az 1 olabilir.");
    expect(V.tooLarge("Raf", "9")).toBe("Raf en çok 9 olabilir.");
    expect(V.number("Fiyat")).toMatch(/^Fiyat bir sayı/);
    expect(V.date("Gün")).toMatch(/^Gün geçerli bir tarih/);
    expect(V.time("Saat")).toMatch(/^Saat geçerli bir saat/);
    expect(V.choice("Tür")).toBe("Tür için listeden bir değer seçin.");
    expect(L.remove.done("Ürün", "Çay")).toBe("Ürün silindi: Çay");
    expect(L.remove.doneMany("2")).toBe("2 kayıt silindi");
    expect(L.remove.restored("Çay")).toBe("Geri getirildi: Çay");
    expect(L.remove.restoredMany("2")).toBe("2 kayıt geri getirildi");
    expect(L.bulk.selected("2")).toBe("2 kayıt seçili");
    expect(L.bulk.updateTitle("Tür", "2")).toBe("2 kaydın Tür alanı");
    expect(L.bulk.updated("2")).toBe("2 kayıt güncellendi");
    expect(L.bulk.skipped("1")).toMatch(/^1 kayıt değiştirilemedi/);
    expect(L.print.selected("2")).toBe("Seçili 2 kaydı yazdır");
    expect(L.exporting.done("3", "a.xlsx")).toBe(
      "3 kayıt dışa aktarıldı: a.xlsx"
    );
    expect(L.importing.title("Ürünler")).toBe("Ürünler içe aktar");
    expect(L.importing.picked("a.csv", "2")).toBe("a.csv · 2 satır");
    expect(L.importing.column("Ad")).toBe("Ad sütunu");
    expect(L.importing.example("Su")).toBe("Örnek: Su");
    expect(L.importing.missing("Ad")).toBe(
      "Zorunlu alanlar için sütun seçin: Ad."
    );
    expect(L.importing.summary("2", "1")).toBe(
      "2 yeni kayıt eklenecek, 1 kayıt güncellenecek."
    );
    expect(L.importing.errors("3")).toBe("3 satırda sorun var");
    expect(L.importing.errorRow("2", null, "Boş.")).toBe("Satır 2: Boş.");
    expect(L.importing.errorRow("2", "Ad", "Boş.")).toBe("Satır 2, Ad: Boş.");
    expect(L.importing.moreErrors("4")).toBe("ve 4 satır daha");
    expect(L.importing.hasErrors("1")).toMatch(/^Dosyada 1 hatalı satır/);
    expect(L.importing.done("2", "0")).toBe(
      "İçe aktarıldı: 2 yeni, 0 güncellenen kayıt"
    );
    expect(L.importing.undone("2")).toBe("İçe aktarma geri alındı: 2 kayıt");
    expect(L.importing.undoSkipped("1")).toMatch(/^1 kayıt sonradan/);
    expect(
      L.importing.undoSkipped("3", "Okuması olan personel silinmez.")
    ).toBe("3 kayıt geri alınmadı: Okuması olan personel silinmez.");
    expect(L.drafts.found("13.11.2026 14:05")).toContain("13.11.2026 14:05");
  });
});
