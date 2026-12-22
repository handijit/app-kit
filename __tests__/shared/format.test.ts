import {
  asKurus,
  asPct2,
  asPpm,
  asPrice4,
  asQty4,
  asRate6,
} from "@handijitcom/decimal";
import { describe, expect, test, vi } from "vitest";

import {
  createFormat,
  totalText,
  DEFAULT_TIME_ZONE,
  daysUntil,
  formatBytes,
  formatDateTime,
  formatDay,
  formatKurus,
  formatMoney,
  formatPct,
  formatPpm,
  formatPrice,
  formatQuantity,
  formatRate,
  formatRelativeDay,
  formatScaled,
  todayIso,
} from "@handijitcom/app-kit";

import { zonedDay } from "../../lib/shared/format/calendar";
import {
  scaledText,
  separatorsOf,
  signed,
} from "../../lib/shared/format/number-text";

describe("formatScaled", () => {
  test("should write a safe integer at a scale with the chosen decimals", () => {
    expect(formatScaled(125_000, 4)).toBe("12,5");
    expect(formatScaled(125_000, 4, { minDecimals: 2 })).toBe("12,50");
    expect(formatScaled(23_457, 4, { maxDecimals: 3 })).toBe("2,346");
    expect(formatScaled(30_000, 4, { maxDecimals: 0 })).toBe("3");
    expect(formatScaled(1_234_500, 4, { minDecimals: 2, maxDecimals: 4 })).toBe(
      "123,45"
    );
    expect(formatScaled(123_456_789_012, 2)).toBe("1.234.567.890,12");
    expect(formatScaled(12, 0, { maxDecimals: 2, minDecimals: 2 })).toBe(
      "12,00"
    );
  });

  test("should be exact for every safe integer", () => {
    expect(formatScaled(Number.MAX_SAFE_INTEGER, 2)).toBe(
      "90.071.992.547.409,91"
    );
    expect(formatScaled(-Number.MAX_SAFE_INTEGER, 4, { maxDecimals: 0 })).toBe(
      "-900.719.925.474"
    );
  });

  test("should round once, half away from zero", () => {
    expect(formatScaled(25, 1, { maxDecimals: 0 })).toBe("3");
    expect(formatScaled(-25, 1, { maxDecimals: 0 })).toBe("-3");
    expect(formatScaled(1_449, 3, { maxDecimals: 2 })).toBe("1,45");
  });

  test("should write a negative value that rounds to zero as 0", () => {
    expect(formatScaled(-1, 4, { maxDecimals: 0 })).toBe("0");
    expect(formatScaled(-0, 2, { minDecimals: 2 })).toBe("0,00");
  });

  test("should show maxDecimals when minDecimals is above it", () => {
    expect(formatScaled(12_345, 2, { minDecimals: 4, maxDecimals: 1 })).toBe(
      "123,5"
    );
  });

  test("should throw a TypeError for a value that is not a safe integer", () => {
    expect(() => formatScaled(1.5, 2)).toThrow(TypeError);
    expect(() => formatScaled(Number.NaN, 2)).toThrow(TypeError);
    expect(() => formatScaled(Number.POSITIVE_INFINITY, 2)).toThrow(TypeError);
    expect(() => formatScaled(Number.MAX_SAFE_INTEGER + 1, 2)).toThrow(
      TypeError
    );
  });
});

describe("formatQuantity", () => {
  test("should write a Qty4 with the unit's decimals", () => {
    expect(formatQuantity(asQty4(125_000), 3)).toBe("12,5");
    expect(formatQuantity(asQty4(125_000), 0)).toBe("13");
    expect(formatQuantity(asQty4(12_345_678), 3)).toBe("1.234,568");
    expect(formatQuantity(asQty4(25_000), 3, "kg")).toBe("2,5 kg");
    expect(formatQuantity(asQty4(30_000), 0, "adet")).toBe("3 adet");
    expect(formatQuantity(asQty4(1), 9)).toBe("0,0001");
    expect(formatQuantity(asQty4(15_000), -2)).toBe("2");
    expect(formatQuantity(asQty4(15_000), Number.NaN)).toBe("2");
    expect(formatQuantity(asQty4(15_000), 2.9)).toBe("1,5");
    expect(formatQuantity(asQty4(-1), 0)).toBe("0");
  });

  test("should show the empty mark for null and undefined", () => {
    expect(formatQuantity(null, 3)).toBe("–");
    expect(formatQuantity(undefined, 3, "kg")).toBe("–");
  });
});

describe("formatMoney", () => {
  test("should write the lira as @handijitcom/tr does, with TL after it", () => {
    expect(formatMoney(asKurus(123_456))).toBe("1.234,56 TL");
    expect(formatMoney(asKurus(0))).toBe("0,00 TL");
    expect(formatMoney(asKurus(-5))).toBe("-0,05 TL");
    expect(formatMoney(asKurus(123_456), "TRY")).toBe("1.234,56 TL");
  });

  test("should write other currencies at their minor digits", () => {
    expect(formatMoney(asKurus(5000), "USD")).toBe("50,00 USD");
    expect(formatMoney(asKurus(-5000), "EUR")).toBe("-50,00 EUR");
    expect(formatMoney(asKurus(3750), "JPY")).toBe("3.750 JPY");
    expect(formatMoney(asKurus(12_345), "KWD")).toBe("12,345 KWD");
    expect(formatMoney(asKurus(12_345), "HAS-G")).toBe("12,345 g has");
    expect(formatPrice(asPrice4(123_456), "HAS-G")).toBe("12,3456 g has");
  });

  test("should show the empty mark for null and undefined", () => {
    expect(formatMoney(null)).toBe("–");
    expect(formatMoney(undefined, "USD")).toBe("–");
  });

  test("should throw a TypeError for a value that is not a safe integer", () => {
    expect(() => formatMoney(1.5 as never)).toThrow(TypeError);
    expect(() => formatMoney(Number.NaN as never)).toThrow(
      "formatMoney: expected a safe integer, received NaN"
    );
    expect(() => formatMoney(Number.NEGATIVE_INFINITY as never, "USD")).toThrow(
      TypeError
    );
  });

  test("should throw a RangeError for a currency the code table does not know", () => {
    expect(() => formatMoney(asKurus(100), "XYZ")).toThrow(RangeError);
  });
});

describe("formatKurus", () => {
  test("should write an amount without its currency", () => {
    expect(formatKurus(asKurus(123_456))).toBe("1.234,56");
    expect(formatKurus(asKurus(-0))).toBe("0,00");
    expect(formatKurus(asKurus(3750), "JPY")).toBe("3.750");
    expect(formatKurus(null)).toBe("–");
    expect(formatKurus(undefined)).toBe("–");
  });

  test("should throw a RangeError for an unknown currency code", () => {
    expect(() => formatKurus(asKurus(100), "usd")).toThrow(RangeError);
  });
});

describe("formatPrice", () => {
  test("should write a Price4 with 2 to 4 decimals", () => {
    expect(formatPrice(asPrice4(123_456))).toBe("12,3456");
    expect(formatPrice(asPrice4(123_000))).toBe("12,30");
    expect(formatPrice(asPrice4(450))).toBe("0,045");
    expect(formatPrice(asPrice4(123_000), "TRY")).toBe("12,30 TL");
    expect(formatPrice(asPrice4(-123_456), "USD")).toBe("-12,3456 USD");
    expect(formatPrice(null)).toBe("–");
    expect(formatPrice(undefined, "USD")).toBe("–");
  });
});

describe("formatRate", () => {
  test("should write a Rate6 with 4 to 6 decimals", () => {
    expect(formatRate(asRate6(34_123_456))).toBe("34,123456");
    expect(formatRate(asRate6(34_120_000))).toBe("34,1200");
    expect(formatRate(asRate6(3_050_000_000))).toBe("3.050,0000");
    expect(formatRate(undefined)).toBe("–");
    expect(formatRate(null)).toBe("–");
  });
});

describe("formatPct and formatPpm", () => {
  test("should write a Pct2 as a Turkish percentage", () => {
    expect(formatPct(asPct2(2000))).toBe("%20");
    expect(formatPct(asPct2(1250))).toBe("%12,5");
    expect(formatPct(asPct2(1))).toBe("%0,01");
    expect(formatPct(asPct2(-500))).toBe("-%5");
    expect(formatPct(null)).toBe("–");
    expect(formatPct(undefined)).toBe("–");
  });

  test("should write a Ppm as a percentage", () => {
    expect(formatPpm(asPpm(17_925))).toBe("%1,7925");
    expect(formatPpm(asPpm(20_000))).toBe("%2");
    expect(formatPpm(asPpm(18_900))).toBe("%1,89");
    expect(formatPpm(undefined)).toBe("–");
    expect(formatPpm(null)).toBe("–");
  });
});

describe("formatDay", () => {
  test("should show a calendar day as it stands", () => {
    expect(formatDay("2026-11-10")).toBe("10.11.2026");
    expect(formatDay("0050-06-15")).toBe("15.06.0050");
    expect(formatDay("9999-12-31")).toBe("31.12.9999");
  });

  test("should show the empty mark for what is not a day", () => {
    expect(formatDay(null)).toBe("–");
    expect(formatDay(undefined)).toBe("–");
    expect(formatDay("")).toBe("–");
    expect(formatDay("2026-11")).toBe("–");
    expect(formatDay("2026-02-30")).toBe("–");
    expect(formatDay("abcdefghijkl")).toBe("–");
    // tr does not write the year 0000 (Intl's 1 BC).
    expect(formatDay("0000-01-01")).toBe("–");
  });

  test("should show an instant on its day in the company's time zone", () => {
    // 22:30 UTC is already the next day in Istanbul (UTC+3).
    expect(formatDay("2026-11-10T22:30:00.000Z")).toBe("11.11.2026");
    expect(
      formatDay("2026-11-10T22:30:00.000Z", { timeZone: "Europe/London" })
    ).toBe("10.11.2026");
    // Not the contract's instant text (no milliseconds): nothing to show.
    expect(formatDay("2026-11-10T14:05:00Z")).toBe("–");
  });

  test("should throw for an unknown time zone", () => {
    expect(() =>
      formatDay("2026-11-10T22:30:00.000Z", { timeZone: "Mars/Olympus" })
    ).toThrow(RangeError);
  });
});

describe("formatDateTime", () => {
  test("should show an instant's time in the company's time zone", () => {
    expect(formatDateTime("2026-11-10T11:05:00.000Z")).toBe("10.11.2026 14:05");
    expect(
      formatDateTime("2026-11-10T11:05:00.000Z", { timeZone: "UTC" })
    ).toBe("10.11.2026 11:05");
    expect(formatDateTime(Date.parse("2026-11-10T11:05:00.000Z"))).toBe(
      "10.11.2026 14:05"
    );
    expect(formatDateTime(new Date("2026-11-10T11:05:00.000Z"))).toBe(
      "10.11.2026 14:05"
    );
    expect(formatDateTime(-0)).toBe("01.01.1970 02:00");
  });

  test("should show the empty mark for what is not an instant", () => {
    expect(formatDateTime("2026-11-10")).toBe("–");
    expect(formatDateTime("")).toBe("–");
    expect(formatDateTime(Number.NaN)).toBe("–");
    expect(formatDateTime(Number.POSITIVE_INFINITY)).toBe("–");
    expect(formatDateTime(new Date(Number.NaN))).toBe("–");
    expect(formatDateTime(Date.UTC(10_000, 0, 1))).toBe("–");
    expect(formatDateTime(null)).toBe("–");
    expect(formatDateTime(undefined)).toBe("–");
  });

  test("should throw for an unknown time zone", () => {
    expect(() => formatDateTime(0, { timeZone: "Not/AZone" })).toThrow(
      RangeError
    );
  });
});

describe("formatRelativeDay", () => {
  test("should name the days near today in Turkish", () => {
    const today = "2026-11-10";
    expect(formatRelativeDay("2026-11-10", today)).toBe("bugün");
    expect(formatRelativeDay("2026-11-09", today)).toBe("dün");
    expect(formatRelativeDay("2026-11-08", today)).toBe("2 gün önce");
    expect(formatRelativeDay("2026-11-04", today)).toBe("6 gün önce");
    expect(formatRelativeDay("2026-11-11", today)).toBe("yarın");
    expect(formatRelativeDay("2026-11-12", today)).toBe("2 gün sonra");
    expect(formatRelativeDay("2026-12-10", today)).toBe("30 gün sonra");
  });

  test("should write the date further away", () => {
    const today = "2026-11-10";
    expect(formatRelativeDay("2026-11-03", today)).toBe("03.11.2026");
    expect(formatRelativeDay("2026-12-11", today)).toBe("11.12.2026");
  });

  test("should show the empty mark for what is not a day", () => {
    expect(formatRelativeDay("nope", "2026-11-10")).toBe("–");
    expect(formatRelativeDay("2026-11-10", "nope")).toBe("10.11.2026");
  });
});

describe("formatBytes", () => {
  test("should write a size in the largest unit below 1024", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(4.2 * 1024 * 1024)).toBe("4,2 MB");
    expect(formatBytes(5 * 1024 ** 4)).toBe("5.120 GB");
    expect(formatBytes(-100)).toBe("-100 B");
    expect(formatBytes(-2048)).toBe("-2 KB");
  });

  test("should step up when the text would round to 1024 of a unit", () => {
    expect(formatBytes(1024 * 1024 - 20)).toBe("1 MB");
  });
});

describe("createFormat", () => {
  test("should take another locale, currency, time zone and words", () => {
    const format = createFormat({
      locale: "en-GB",
      currency: "EUR",
      timeZone: "UTC",
      empty: "n/a",
      percent: (digits) => `${digits}%`,
      relative: {
        today: "today",
        daysAgo: (days) => `${String(days)} days ago`,
      },
      byteUnits: ["bytes", "KiB"],
    });
    expect(format.formatMoney(asKurus(123_456))).toBe("1,234.56 EUR");
    expect(format.formatMoney(asKurus(123_456), "TRY")).toBe("1,234.56 TRY");
    expect(format.formatKurus(asKurus(123_456))).toBe("1,234.56");
    expect(format.formatPrice(asPrice4(123_000), "TRY")).toBe("12.30 TRY");
    expect(format.formatPct(asPct2(1250))).toBe("12.5%");
    expect(format.formatPct(asPct2(-1250))).toBe("-12.5%");
    expect(format.formatMoney(null)).toBe("n/a");
    expect(format.formatDay("2026-11-10")).toBe("10/11/2026");
    expect(format.formatDay("2026-11-10T22:30:00.000Z")).toBe("10/11/2026");
    expect(format.formatDateTime("2026-11-10T11:05:00.000Z")).toBe(
      "10/11/2026, 11:05"
    );
    expect(format.formatDateTime(Number.NaN)).toBe("n/a");
    expect(format.formatRelativeDay("2026-11-10", "2026-11-10")).toBe("today");
    expect(format.formatRelativeDay("2026-11-08", "2026-11-10")).toBe(
      "2 days ago"
    );
    // The words left out stay Turkish.
    expect(format.formatRelativeDay("2026-11-09", "2026-11-10")).toBe("dün");
    expect(format.formatBytes(10)).toBe("10 bytes");
    // Past the last unit the value keeps growing in it.
    expect(format.formatBytes(3 * 1024 * 1024)).toBe("3,072 KiB");
  });

  test("should write the lira sign when asked", () => {
    const format = createFormat({ liraSign: true });
    expect(format.formatMoney(asKurus(123_456))).toBe("₺1.234,56");
    expect(format.formatMoney(asKurus(-123_456))).toBe("-₺1.234,56");
    expect(format.formatPrice(asPrice4(123_000), "TRY")).toBe("₺12,30");
    expect(format.formatPrice(asPrice4(-123_000), "TRY")).toBe("-₺12,30");
    expect(format.formatPrice(asPrice4(-0), "TRY")).toBe("₺0,00");
    expect(format.formatMoney(asKurus(5000), "USD")).toBe("50,00 USD");
  });

  test("should ignore the lira sign outside Turkish locales", () => {
    const format = createFormat({ locale: "en-US", liraSign: true });
    expect(format.formatMoney(asKurus(123_456))).toBe("1,234.56 TRY");
    expect(format.formatPrice(asPrice4(123_000), "TRY")).toBe("12.30 TRY");
  });

  test("should treat a bare tr locale as Turkish", () => {
    const format = createFormat({ locale: "tr" });
    expect(format.formatMoney(asKurus(100))).toBe("1,00 TL");
  });

  test("should keep a default currency other than TRY", () => {
    const format = createFormat({ currency: "USD" });
    expect(format.formatMoney(asKurus(100))).toBe("1,00 USD");
    expect(format.formatKurus(asKurus(3750), "JPY")).toBe("3.750");
  });

  test("should pad a Gregorian year with the locale's own zero", () => {
    const format = createFormat({ locale: "ar-EG" });
    expect(format.formatDay("0050-06-15")).toBe("١٥‏/٠٦‏/٠٠٥٠");
  });

  test("should leave an era's year as Intl writes it", () => {
    const format = createFormat({ locale: "ja-JP-u-ca-japanese" });
    const text = format.formatDay("2026-11-10");
    expect(text).toBe(
      new Intl.DateTimeFormat("ja-JP-u-ca-japanese", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      }).format(Date.UTC(2026, 10, 10))
    );
  });

  test("should write a time zone it has seen again the same way", () => {
    const format = createFormat();
    expect(format.formatDateTime(0, { timeZone: "Asia/Tokyo" })).toBe(
      "01.01.1970 09:00"
    );
    expect(
      format.formatDay("1970-01-01T00:00:00.000Z", { timeZone: "Asia/Tokyo" })
    ).toBe("01.01.1970");
    expect(format.formatDateTime(60_000, { timeZone: "Asia/Tokyo" })).toBe(
      "01.01.1970 09:01"
    );
  });
});

describe("separatorsOf", () => {
  test("should read the separators of a locale from Intl", () => {
    expect(separatorsOf("tr-TR")).toEqual({
      group: ".",
      decimal: ",",
      minus: "-",
    });
    expect(separatorsOf("en-US")).toEqual({
      group: ",",
      decimal: ".",
      minus: "-",
    });
  });

  test("should fall back to the programmer's where Intl gives none", () => {
    expect(separatorsOf("xx", () => [])).toEqual({
      group: ",",
      decimal: ".",
      minus: "-",
    });
  });
});

describe("scaledText and signed", () => {
  const separators = { group: ".", decimal: ",", minus: "−" };

  test("should split the digits from the sign", () => {
    expect(scaledText(-123_456, 2, 2, 2, separators)).toEqual({
      digits: "1.234,56",
      isNegative: true,
    });
    expect(scaledText(1200, 2, 0, 2, separators)).toEqual({
      digits: "12",
      isNegative: false,
    });
  });

  test("should put the locale's minus before a negative text", () => {
    expect(signed({ digits: "5", isNegative: true }, separators)).toBe("−5");
    expect(signed({ digits: "5", isNegative: false }, separators)).toBe("5");
  });
});

describe("todayIso", () => {
  test("should answer today in the company's time zone, not the computer's", () => {
    expect(DEFAULT_TIME_ZONE).toBe("Europe/Istanbul");
    // 22:30 UTC on the 5th is 01:30 on the 6th in Istanbul.
    expect(todayIso(Date.parse("2026-01-05T22:30:00.000Z"))).toBe("2026-01-06");
    expect(todayIso("2026-01-05T22:30:00.000Z", "Europe/London")).toBe(
      "2026-01-05"
    );
    expect(todayIso(new Date("2026-01-05T10:00:00.000Z"))).toBe("2026-01-05");
  });

  test("should default to the clock's time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T21:30:00.000Z"));
    expect(todayIso()).toBe("2027-01-01");
    vi.useRealTimers();
  });

  test("should throw a RangeError for a string that is not an instant", () => {
    expect(() => todayIso("not a time")).toThrow(
      'todayIso: expected an instant, received "not a time"'
    );
    expect(() => todayIso("2026-01-05")).toThrow(RangeError);
    expect(() => todayIso("")).toThrow(RangeError);
  });

  test("should throw for an unknown time zone or an invalid time", () => {
    expect(() => todayIso(0, "Nowhere/Land")).toThrow(RangeError);
    expect(() => todayIso(Number.NaN)).toThrow(RangeError);
  });
});

describe("zonedDay", () => {
  test("should answer the day, or null where the date package throws", () => {
    expect(zonedDay(0, "UTC")).toBe("1970-01-01");
    expect(zonedDay(Number.NaN, "UTC")).toBe(null);
    expect(zonedDay(0, "Nowhere/Land")).toBe(null);
  });
});

describe("daysUntil", () => {
  test("should count the days from today to a calendar day", () => {
    expect(daysUntil("2026-11-15", "2026-11-10")).toBe(5);
    expect(daysUntil("2026-11-05", "2026-11-10")).toBe(-5);
    expect(daysUntil("2026-03-30", "2026-03-28")).toBe(2);
    expect(daysUntil("2024-03-01", "2024-02-28")).toBe(2);
  });

  test("should answer NaN when either is not a calendar day", () => {
    expect(daysUntil("x", "2026-11-10")).toBe(Number.NaN);
    expect(daysUntil("2026-11-10", "")).toBe(Number.NaN);
    expect(daysUntil("2026-11-15T00:00:00.000Z", "2026-11-10")).toBe(
      Number.NaN
    );
  });

  test("should answer NaN for the year 0000, which the date package does not count", () => {
    expect(daysUntil("0000-01-01", "2026-11-10")).toBe(Number.NaN);
  });

  test("should default today to the clock's day in Istanbul", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-10T22:30:00.000Z"));
    expect(daysUntil("2026-11-12")).toBe(1);
    vi.useRealTimers();
  });
});

describe("totalText", () => {
  test("should write a count, and a plus where it stopped", () => {
    expect(totalText({ total: 1204 })).toBe("1.204");
    expect(totalText({ total: 10_000, isTotalCapped: true })).toBe("10.000+");
    expect(totalText({ total: 1204, isTotalCapped: false }, "en-US")).toBe(
      "1,204"
    );
  });
});
