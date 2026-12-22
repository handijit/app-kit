import { describe, expect, test } from "vitest";

import {
  COMMON_MESSAGE_MARKS,
  fillMessage,
  messageMoment,
} from "@handijitcom/app-kit";

describe("fillMessage", () => {
  test("should fill the marks, tidy each line and keep the lines", () => {
    expect(
      fillMessage(
        "Sayın {müşteri},  {cihaz} hazır .\n\n\n\n Kalemler:\n{kalemler}\n Toplam: {toplam} {yok}",
        {
          müşteri: "Ayşe Yılmaz",
          cihaz: "Arçelik çamaşır makinesi",
          kalemler: "• Pompa: 850,00 TL\n• İşçilik: 400,00 TL",
          toplam: "1.250,00 TL",
          yok: null,
        }
      )
    ).toBe(
      "Sayın Ayşe Yılmaz, Arçelik çamaşır makinesi hazır.\n\nKalemler:\n• Pompa: 850,00 TL\n• İşçilik: 400,00 TL\nToplam: 1.250,00 TL"
    );
  });

  test("should read a mark without a value as empty and keep a brace that is no mark", () => {
    expect(fillMessage("{a} ve { b} {", {})).toBe("ve {");
  });

  // Guard: "Teşekkürler, {firma}" without a company went out as "Teşekkürler,".
  test.each([
    ["at the end", "Demir Market, {yok}", "Demir Market"],
    ["before a full stop", "Demir Market, {yok}.", "Demir Market."],
    ["at the start", "{yok}, saat 10:00", "saat 10:00"],
    ["in the middle", "Salı, {yok}, 10:00", "Salı, 10:00"],
    ["in a row at the end", "Demir Market, {yok}, {boş}", "Demir Market"],
    ["in a row at the start", "{yok}, {boş}, 10:00", "10:00"],
    ["in a row in the middle", "Salı, {yok}, {boş}, 10:00", "Salı, 10:00"],
    ["in a row without commas", "Salı {yok} {boş} 10:00", "Salı 10:00"],
    ["at a sentence's start", "Bekleriz. {yok}, 10:00", "Bekleriz. 10:00"],
    ["in brackets", "Yer ({yok}, Merkez, {boş})", "Yer (Merkez)"],
    ["alone on its line", "Bekleriz.\n{yok}, {boş}\nOto", "Bekleriz.\n\nOto"],
    ["inside a word", "10{yok}00", "1000"],
    ["with a value of spaces", "Demir Market, {uzay}", "Demir Market"],
  ])("should take an empty mark's comma away %s", (_where, text, filled) => {
    expect(fillMessage(text, { yok: "", boş: null, uzay: "  " })).toBe(filled);
  });

  test.each([
    ["Merhaba {yok}, randevunuz var.", "Merhaba, randevunuz var."],
    ["Merhaba {yok},\nbekleriz", "Merhaba,\nbekleriz"],
    ["Salı, {yok} bekleriz,", "Salı, bekleriz,"],
    ["Bekleriz, {ad},", "Bekleriz, Ay, Yıldız,,"],
    ["Bir, iki,, üç... {yok}", "Bir, iki,, üç..."],
    ["Toplam: {yok}", "Toplam:"],
  ])("should keep the text's own punctuation: %s", (text, filled) => {
    expect(fillMessage(text, { ad: "Ay, Yıldız," })).toBe(filled);
  });

  // Guard: a mark named like an object's own machinery printed its source text.
  test("should not read a mark from the object's prototype", () => {
    expect(fillMessage("Merhaba {constructor}{toString}.", {})).toBe(
      "Merhaba."
    );
  });
});

test("messageMoment should write the day and the hour in Istanbul", () => {
  expect(messageMoment("2026-12-21T07:00:00.000Z")).toEqual({
    tarih: "21.12.2026",
    saat: "10:00",
  });
});

test("COMMON_MESSAGE_MARKS should name the marks every text fills", () => {
  expect(COMMON_MESSAGE_MARKS).toEqual({
    recipient: "müşteri",
    company: "firma",
    phone: "telefon",
  });
});
