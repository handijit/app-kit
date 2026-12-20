import { describe, expect, test } from "vitest";

import {
  WHATSAPP_TEXT_MAX,
  whatsAppLinks,
  whatsAppNumber,
} from "@handijitcom/app-kit";

describe("whatsAppNumber", () => {
  test.each([
    ["0532 123 45 67", "905321234567"],
    ["+90 (532) 123-45-67", "905321234567"],
    ["5321234567", "905321234567"],
    ["0090 532 123 45 67", "905321234567"],
  ])("should give a Turkish mobile phone %s as %s", (phone, number) => {
    expect(whatsAppNumber(phone)).toBe(number);
  });

  test.each([
    ["a landline", "0212 123 45 67"],
    ["a foreign number", "+49 151 23456789"],
    ["a broken number", "0532 12"],
    ["nothing", null],
    ["a number value", 5_321_234_567],
  ])("should give null for %s", (_case, phone) => {
    expect(whatsAppNumber(phone)).toBeNull();
  });
});

describe("whatsAppLinks", () => {
  test("should write the application's link and the web link with the text encoded", () => {
    const text =
      "Sayın Ayşe Yılmaz,\n34 ABC 123 aracınız hazır & teslim alabilirsiniz.";
    expect(whatsAppLinks("905321234567", text)).toEqual({
      app: `whatsapp://send?phone=905321234567&text=${encodeURIComponent(text)}`,
      web: `https://wa.me/905321234567?text=${encodeURIComponent(text)}`,
    });
    expect(whatsAppLinks("905321234567", "a&b=c#d").web).toBe(
      "https://wa.me/905321234567?text=a%26b%3Dc%23d"
    );
  });

  test("should hold a ready message, not a document", () => {
    expect(WHATSAPP_TEXT_MAX).toBe(4000);
  });
});
