import { formatDateTime, formatDay, formatScaled } from "@handijitcom/app-kit";
import { isCalendarDate, isInstant } from "@handijitcom/data";
import {
  instantToZonedTime,
  isTimeOfDay,
  zonedTimeToInstant,
} from "@handijitcom/date";
import {
  formatIban,
  formatPhone,
  isIban,
  isTckn,
  isVkn,
  normalizePhone,
} from "@handijitcom/tr";

import type {
  FieldDef,
  NumberScale,
  AnyRecordDefinition,
  TextRef,
} from "../definition";
import type { RecordTexts } from "../texts";

/** A form's values by field key: text, a scaled integer, a boolean or null for an empty field. */
type FormValues = Record<string, unknown>;

/** The digits a scale's integer is shown with, and the sign before it (a percent). */
const SCALE_DIGITS: Readonly<Record<NumberScale, number>> = {
  kurus: 2,
  qty4: 4,
  price4: 4,
  rate6: 6,
  pct2: 2,
  // 17925 ppm reads "%1,7925": a percent with four decimals.
  ppm: 4,
};

/** Whether the scale is shown as a percent ("%12,5"). */
const isPercent = (scale: NumberScale): boolean =>
  scale === "pct2" || scale === "ppm";

/** Whether a value counts as empty: null, undefined or text of blanks. */
const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  (typeof value === "string" && value.trim() === "");

/** The values a new record's form opens with: each field's default, a boolean false, else empty. */
const initialValues = (definition: AnyRecordDefinition): FormValues =>
  Object.fromEntries(
    Object.entries(definition.fields).map(([key, field]) => [
      key,
      field.default ?? (field.kind === "boolean" ? false : null),
    ])
  );

/** A row's values as the form edits them (only the definition's fields). */
const valuesOf = (
  definition: AnyRecordDefinition,
  row: Readonly<Record<string, unknown>>
): FormValues =>
  Object.fromEntries(
    Object.keys(definition.fields).map((key) => [key, row[key] ?? null])
  );

/** Whether two forms hold the same values (a scaled integer, a text, a boolean or null). */
const sameValues = (a: FormValues, b: FormValues): boolean =>
  Object.keys({ ...a, ...b }).every(
    (key) => (a[key] ?? null) === (b[key] ?? null)
  );

/** A number at its scale as a person reads it ("1.234,56", "%12,5"); null for a plain integer. */
const formatNumber = (scale: NumberScale | null, value: number): string => {
  if (scale === null) return formatScaled(value, 0);
  const digits = SCALE_DIGITS[scale];
  const minDecimals = scale === "kurus" ? 2 : 0;
  // pct2 2000 → 20 at two digits; ppm 17925 → 1,7925 at four.
  const text = formatScaled(value, digits, { minDecimals });
  return isPercent(scale) ? `%${text}` : text;
};

/**
 * An instant as the value of an `<input type="datetime-local">`: its Istanbul wall clock
 * ("2026-11-14T09:30"); empty for none.
 */
const toLocalInput = (instant: unknown): string => {
  if (typeof instant !== "string" || !isInstant(instant)) return "";
  const zoned = instantToZonedTime(Date.parse(instant));
  return `${zoned.date}T${zoned.time.slice(0, 5)}`;
};

/** The instant (ISO, UTC) an `<input type="datetime-local">` value stands for; null for none. */
const fromLocalInput = (text: string): string | null => {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(text);
  if (match === null) return null;
  return new Date(
    zonedTimeToInstant(match[1] as string, match[2] as string)
  ).toISOString();
};

/** How a field's value reads in a list cell, a comparison or a print: "–" for none. */
const displayValue = (
  field: FieldDef,
  value: unknown,
  texts: RecordTexts["values"],
  /** A label as shown: its term, or the text (`RecordTerms.label`). */
  label: (text: TextRef) => string,
  /** The `ref` field's display text, from the row (`<field>__display`). */
  display?: unknown
): string => {
  if (isEmpty(value)) return texts.empty;
  switch (field.kind) {
    case "number":
    case "integer":
      return typeof value === "number"
        ? formatNumber(field.kind === "number" ? field.scale : null, value)
        : String(value);
    case "boolean":
      return value === true ? texts.yes : texts.no;
    case "date":
      return typeof value === "string" && isCalendarDate(value)
        ? formatDay(value)
        : String(value);
    case "instant":
      return typeof value === "string" && isInstant(value)
        ? formatDateTime(value)
        : String(value);
    case "choice": {
      const option = field.options.find((item) => item.value === value);
      return option === undefined ? String(value) : label(option.label);
    }
    case "ref":
      return typeof display === "string" && display !== ""
        ? display
        : String(value);
    case "phone":
      return formatPhone(String(value)) ?? String(value);
    case "iban":
      return formatIban(String(value)) ?? String(value);
    default:
      return String(value);
  }
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Why a field's value cannot be saved, in a sentence that says what to do; null when it can.
 * The checks are the data contract's: required, length, the scale's bounds, a calendar date, an
 * instant, a time of day, a choice from the list, and tr's checks of a phone, an IBAN, a tax
 * number and an identity number.
 */
const fieldProblem = (
  field: FieldDef,
  label: string,
  value: unknown,
  texts: RecordTexts["validation"]
): string | null => {
  if (isEmpty(value) || (field.kind === "boolean" && value === false)) {
    return field.required === true && field.kind !== "boolean"
      ? texts.required(label)
      : null;
  }
  switch (field.kind) {
    case "text":
    case "code":
      if (typeof value !== "string") return texts.required(label);
      return field.maxLength !== undefined &&
        value.trim().length > field.maxLength
        ? texts.tooLong(label, field.maxLength)
        : null;
    case "number":
    case "integer": {
      if (typeof value !== "number" || !Number.isSafeInteger(value))
        return texts.number(label);
      const scale = field.kind === "number" ? field.scale : null;
      // A bound left out is the contract's: no negative amount unless the field allows it.
      const min = field.min ?? 0;
      if (value < min) return texts.tooSmall(label, formatNumber(scale, min));
      if (field.max !== undefined && value > field.max)
        return texts.tooLarge(label, formatNumber(scale, field.max));
      return null;
    }
    case "date":
      return typeof value === "string" && isCalendarDate(value)
        ? null
        : texts.date(label);
    case "instant":
      return typeof value === "string" && isInstant(value)
        ? null
        : texts.date(label);
    case "time-of-day":
      return isTimeOfDay(value) ? null : texts.time(label);
    case "choice":
      return field.options.some((option) => option.value === value)
        ? null
        : texts.choice(label);
    case "email":
      return typeof value === "string" && EMAIL.test(value.trim())
        ? null
        : texts.email;
    case "phone":
      return normalizePhone(value) === undefined ? texts.phone : null;
    case "iban":
      return isIban(value) ? null : texts.iban;
    case "vkn":
      return isVkn(value) ? null : texts.vkn;
    case "tckn":
      return isTckn(value) ? null : texts.tckn;
    default:
      return null;
  }
};

/**
 * The form's values as main stores them: text trimmed, an empty text null, a phone in E.164
 * ("+905321234567"), an IBAN without spaces in capitals, an e-mail address in lower case.
 * Read-only fields (main fills them) are left out.
 */
const valuesToSave = (
  definition: AnyRecordDefinition,
  values: FormValues
): FormValues => {
  const saved: FormValues = {};
  for (const [key, field] of Object.entries(definition.fields)) {
    if (field.readOnly === true) continue;
    const value = values[key];
    if (typeof value !== "string") {
      saved[key] = value ?? null;
      continue;
    }
    const text = value.trim();
    if (text === "") saved[key] = null;
    else if (field.kind === "phone") saved[key] = normalizePhone(text) ?? text;
    // tr groups a valid IBAN by four in capitals; without the spaces it is the stored form.
    else if (field.kind === "iban")
      saved[key] = formatIban(text)?.replaceAll(" ", "") ?? text;
    else if (field.kind === "email") saved[key] = text.toLowerCase();
    else saved[key] = text;
  }
  return saved;
};

export type { FormValues };
export {
  displayValue,
  fieldProblem,
  formatNumber,
  fromLocalInput,
  initialValues,
  isEmpty,
  isPercent,
  sameValues,
  SCALE_DIGITS,
  toLocalInput,
  valuesOf,
  valuesToSave,
};
