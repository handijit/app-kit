import { isCalendarDate, isInstant } from "@handijitcom/data";
import { SCALE } from "@handijitcom/decimal";
import type {
  Kurus,
  Pct2,
  Ppm,
  Price4,
  Qty4,
  Rate6,
} from "@handijitcom/decimal";
import { formatLira } from "@handijitcom/tr";
import { currencyLabelOf, minorUnitOf } from "@handijitcom/tr-codes";

import { DEFAULT_TIME_ZONE, daysUntil, zonedDay } from "./calendar";
import { scaledText, separatorsOf, signed } from "./number-text";

/** The words of `formatRelativeDay`. */
type RelativeDayLabels = {
  /** The same day. */
  today: string;
  /** One day before. */
  yesterday: string;
  /** One day after. */
  tomorrow: string;
  /** 2–6 days before. */
  daysAgo: (days: number) => string;
  /** 2–30 days after. */
  daysLater: (days: number) => string;
};

/** How many decimals `formatScaled` shows. */
type ScaledFormatOptions = {
  /** Trailing zeros are dropped down to this many decimals (default 0). */
  minDecimals?: number;
  /** The value is rounded, half away from zero, to this many decimals (default its scale). */
  maxDecimals?: number;
};

/** The time zone a day or a time is shown in. */
type TimeZoneOptions = {
  /** An IANA time zone; default the `timeZone` of `createFormat` (the company's). */
  timeZone?: string;
};

type FormatOptions = {
  /** The BCP 47 locale of every number and date (default `tr-TR`). */
  locale?: string;
  /** The currency of an amount or a price written without one (default `TRY`). A `@handijitcom/tr-codes` code. */
  currency?: string;
  /** Write the lira as "₺1.234,56" instead of "1.234,56 TL" (default `false`; Turkish locales). */
  liraSign?: boolean;
  /** The company's IANA time zone, in which days and times are shown (default `Europe/Istanbul`). */
  timeZone?: string;
  /** What an empty value shows (default an en dash, so it is never mistaken for zero). */
  empty?: string;
  /** Writes a percentage around its digits (default `%20`, the Turkish way). */
  percent?: (digits: string) => string;
  /** The words of `formatRelativeDay` (default Turkish). */
  relative?: Partial<RelativeDayLabels>;
  /** The units of `formatBytes`, from bytes up (default `B`, `KB`, `MB`, `GB`). */
  byteUnits?: readonly [string, ...string[]];
};

/** The formatters of one locale and one company. */
type Format = {
  /** A safe integer at `scale` with 0 to `scale` decimals: `formatScaled(125000, 4)` → "12,5". */
  formatScaled: (
    value: number,
    scale: number,
    options?: ScaledFormatOptions
  ) => string;
  /** A `Qty4` with the unit's decimals (0–4; a piece 0, a kilogram 3), and the unit if given: "12,5 kg". */
  formatQuantity: (
    quantity: Qty4 | null | undefined,
    unitDecimals: number,
    unit?: string
  ) => string;
  /** An amount in its currency's minor unit, without the currency: 123456 → "1.234,56". */
  formatKurus: (amount: Kurus | null | undefined, currency?: string) => string;
  /** An amount with its currency: "1.234,56 TL" (`@handijitcom/tr`), "50,00 USD", "12,345 g has". */
  formatMoney: (amount: Kurus | null | undefined, currency?: string) => string;
  /** A `Price4` with 2 to 4 decimals: "12,3456", "12,30"; with a currency "12,30 TL". */
  formatPrice: (price: Price4 | null | undefined, currency?: string) => string;
  /** A `Rate6` with 4 to 6 decimals: 34123456 → "34,123456", 34120000 → "34,1200". */
  formatRate: (rate: Rate6 | null | undefined) => string;
  /** A `Pct2`: 2000 → "%20", 1250 → "%12,5". */
  formatPct: (rate: Pct2 | null | undefined) => string;
  /** A `Ppm` as a percentage: 17925 → "%1,7925". */
  formatPpm: (rate: Ppm | null | undefined) => string;
  /** A calendar day as it stands, an instant on its day in the company's time zone: "10.11.2026". */
  formatDay: (
    value: string | null | undefined,
    options?: TimeZoneOptions
  ) => string;
  /** An instant in the company's time zone: "10.11.2026 14:05". */
  formatDateTime: (
    value: string | number | Date | null | undefined,
    options?: TimeZoneOptions
  ) => string;
  /** "bugün", "dün", "3 gün önce", "yarın", "5 gün sonra", or the date. */
  formatRelativeDay: (iso: string, today: string) => string;
  /** "4,2 MB". */
  formatBytes: (bytes: number) => string;
};

/** Writes an instant (epoch milliseconds) as a day, or a day and a time. */
type Writer = (time: number) => string;

const DEFAULT_RELATIVE: RelativeDayLabels = {
  today: "bugün",
  yesterday: "dün",
  tomorrow: "yarın",
  daysAgo: (days) => `${String(days)} gün önce`,
  daysLater: (days) => `${String(days)} gün sonra`,
};

const DEFAULT_BYTE_UNITS = ["B", "KB", "MB", "GB"] as const;

const BASE_CURRENCY = "TRY";

/**
 * The number and date formatters of a program, for one locale and one company. Every number
 * is a safe integer at the data contract's scale (`@handijitcom/decimal`: `Kurus` in the minor
 * unit of its currency, `Qty4`, `Price4`, `Rate6`, `Pct2`, `Ppm`), rounded once, half away
 * from zero, only in its text; a value that rounds to zero is written without a sign. A value
 * that is not a safe integer is a `TypeError` and a currency `@handijitcom/tr-codes` does not know
 * a `RangeError`: a wrong number on screen is worse than an error. `null` and `undefined` show
 * the empty mark.
 */
const createFormat = ({
  locale = "tr-TR",
  currency: defaultCurrency = BASE_CURRENCY,
  liraSign = false,
  timeZone: defaultTimeZone = DEFAULT_TIME_ZONE,
  empty = "–",
  percent = (digits) => `%${digits}`,
  relative = {},
  byteUnits = DEFAULT_BYTE_UNITS,
}: FormatOptions = {}): Format => {
  const words: RelativeDayLabels = { ...DEFAULT_RELATIVE, ...relative };
  const separators = separatorsOf(locale);
  const isTurkish = /^tr(?:-|$)/i.test(locale);
  // Four year digits, as tr writes them: "15.06.0050", not "15.06.50". Only a Gregorian year
  // is padded, with the locale's own zero ("٠٠٥٠", "००५०"); an era's year (Reiwa 8, Minguo 115,
  // Buddhist 2569) stays as Intl writes it.
  const fullYear = (format: Intl.DateTimeFormat): Writer => {
    const { calendar, numberingSystem } = format.resolvedOptions();
    if (calendar !== "gregory" && calendar !== "iso8601")
      return (time) => format.format(time);
    const zero = new Intl.NumberFormat("en", { numberingSystem }).format(0);
    return (time) =>
      format
        .formatToParts(time)
        .map(({ type, value }) =>
          type === "year"
            ? zero.repeat(Math.max(0, 4 - [...value].length)) + value
            : value
        )
        .join("");
  };
  const day = fullYear(
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    })
  );
  const zoned = new Map<string, [Writer, Writer]>();
  const zonedFormats = (zone: string) => {
    let formats = zoned.get(zone);
    if (formats === undefined) {
      const date = {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: zone,
      } as const;
      formats = [
        fullYear(new Intl.DateTimeFormat(locale, date)),
        fullYear(
          new Intl.DateTimeFormat(locale, {
            ...date,
            hour: "2-digit",
            minute: "2-digit",
          })
        ),
      ];
      zoned.set(zone, formats);
    }
    return formats;
  };
  // An unknown zone throws (Intl); a time tr does not write a day for is the empty mark.
  const inZone = (time: number, zone: string, withTime: 0 | 1): string => {
    const write = zonedFormats(zone)[withTime];
    return zonedDay(time, zone) === null ? empty : write(time);
  };
  const bytesFormat = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
  });

  const text = (
    value: number,
    scale: number,
    minDecimals: number,
    maxDecimals: number
  ) => scaledText(value, scale, minDecimals, maxDecimals, separators);
  const formatScaled = (
    value: number,
    scale: number,
    { minDecimals = 0, maxDecimals = scale }: ScaledFormatOptions = {}
  ): string => signed(text(value, scale, minDecimals, maxDecimals), separators);
  const withCurrency = (
    value: number,
    scale: number,
    minDecimals: number,
    maxDecimals: number,
    currency: string
  ): string => {
    const number = text(value, scale, minDecimals, maxDecimals);
    if (currency === BASE_CURRENCY && isTurkish && liraSign)
      return `${number.isNegative ? separators.minus : ""}₺${number.digits}`;
    const label = isTurkish ? currencyLabelOf(currency) : currency;
    return `${signed(number, separators)} ${label}`;
  };
  const percentText = (value: number, scale: number): string => {
    const number = text(value, scale, 0, scale);
    return `${number.isNegative ? separators.minus : ""}${percent(number.digits)}`;
  };
  const instantOf = (value: string | number | Date): number =>
    typeof value === "string"
      ? isInstant(value)
        ? Date.parse(value)
        : Number.NaN
      : typeof value === "number"
        ? value
        : value.getTime();

  const formatDay = (
    value: string | null | undefined,
    { timeZone = defaultTimeZone }: TimeZoneOptions = {}
  ): string => {
    if (value === null || value === undefined) return empty;
    // A calendar day has no time zone: never moved through the company's. tr does not write
    // the year 0000 (Intl's 1 BC).
    if (isCalendarDate(value))
      return value.startsWith("0000-")
        ? empty
        : day(Date.parse(`${value}T00:00:00.000Z`));
    return isInstant(value) ? inZone(Date.parse(value), timeZone, 0) : empty;
  };

  return {
    formatScaled,
    formatQuantity: (quantity, unitDecimals, unit) => {
      if (quantity === null || quantity === undefined) return empty;
      const places = Math.max(
        0,
        Math.min(SCALE.qty4, Math.trunc(unitDecimals) || 0)
      );
      const number = formatScaled(quantity, SCALE.qty4, {
        maxDecimals: places,
      });
      return unit === undefined ? number : `${number} ${unit}`;
    },
    formatKurus: (amount, currency = defaultCurrency) => {
      if (amount === null || amount === undefined) return empty;
      const digits = minorUnitOf(currency);
      return formatScaled(amount, digits, { minDecimals: digits });
    },
    formatMoney: (amount, currency = defaultCurrency) => {
      if (amount === null || amount === undefined) return empty;
      // The lira's Turkish text is @handijitcom/tr's; it is called, never written again. Checked
      // first: tr says RangeError for a fraction, every formatter here TypeError.
      if (!Number.isSafeInteger(amount))
        throw new TypeError(
          `formatMoney: expected a safe integer, received ${String(amount)}`
        );
      if (currency === BASE_CURRENCY && isTurkish)
        return liraSign
          ? formatLira(amount)
          : `${formatLira(amount, { symbol: false })} TL`;
      const digits = minorUnitOf(currency);
      return withCurrency(amount, digits, digits, digits, currency);
    },
    formatPrice: (price, currency) => {
      if (price === null || price === undefined) return empty;
      return currency === undefined
        ? formatScaled(price, SCALE.price4, { minDecimals: 2 })
        : withCurrency(price, SCALE.price4, 2, SCALE.price4, currency);
    },
    formatRate: (rate) =>
      rate === null || rate === undefined
        ? empty
        : formatScaled(rate, SCALE.rate6, { minDecimals: 4 }),
    formatPct: (rate) =>
      rate === null || rate === undefined
        ? empty
        : percentText(rate, SCALE.pct2),
    formatPpm: (rate) =>
      rate === null || rate === undefined
        ? empty
        : percentText(rate, SCALE.ppm),
    formatDay,
    formatDateTime: (value, { timeZone = defaultTimeZone } = {}) => {
      if (value === null || value === undefined) return empty;
      return inZone(instantOf(value), timeZone, 1);
    },
    formatRelativeDay: (iso, today) => {
      const days = daysUntil(today, iso);
      if (days === 0) return words.today;
      if (days === 1) return words.yesterday;
      if (days > 1 && days < 7) return words.daysAgo(days);
      if (days === -1) return words.tomorrow;
      if (days < -1 && days > -31) return words.daysLater(-days);
      return formatDay(iso);
    },
    formatBytes: (bytes) => {
      if (Math.abs(bytes) < 1024) return `${String(bytes)} ${byteUnits[0]}`;
      let value = bytes / 1024;
      let unit = 1;
      // Step up while the text would read 1024 or more: 1023.96 KB is "1 MB", not "1.024 KB".
      while (
        Math.abs(Math.round(value * 10) / 10) >= 1024 &&
        unit < byteUnits.length - 1
      ) {
        value /= 1024;
        unit += 1;
      }
      return `${bytesFormat.format(value)} ${byteUnits[Math.min(unit, byteUnits.length - 1)] as string}`;
    },
  };
};

export type {
  Format,
  FormatOptions,
  RelativeDayLabels,
  ScaledFormatOptions,
  TimeZoneOptions,
};
export { createFormat };
