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
