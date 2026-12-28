import {
  formatDateTime,
  formatDay,
  formatMoney,
  formatPrice,
  formatScaled,
} from "@handijitcom/app-kit";
import { isCalendarDate, isInstant } from "@handijitcom/data";
import {
  instantToZonedTime,
  isTimeOfDay,
  zonedTimeToInstant,
} from "@handijitcom/date";
import { rescale, toNumber } from "@handijitcom/decimal";
import type { Kurus, Price4 } from "@handijitcom/decimal";
import {
  formatIban,
  formatPhone,
  isIban,
  isTckn,
  isVkn,
  normalizePhone,
} from "@handijitcom/tr";
import {
  currencyLabelOf,
  isCurrencyCode,
  minorUnitOf,
} from "@handijitcom/tr-codes";

import type {
  FieldDef,
  NumberScale,
  AnyRecordDefinition,
  TextRef,
} from "../definition";
import type { RecordTexts } from "../texts";

/**
 * A form's values by field key: text, a scaled integer, a boolean or null for an empty field; a
 * `ref-list` field's ids and a `rows` field's rows as lists (none: the empty list).
 */
type FormValues = Record<string, unknown>;

/** A `rows` field (engine-kit 1.7): a small table of typed columns. */
type RowsField = Extract<FieldDef, { kind: "rows" }>;

/** A `rows` field's row as the form edits it: each column's value by its name. */
type RowsRow = Readonly<Record<string, unknown>>;

/** The most rows a `rows` field keeps when its definition does not say (engine-kit's). */
const MAX_ROWS = 100;

/** Whether the field's value is a list: a `ref-list`'s ids, a `rows` field's rows. */
const isListKind = (field: FieldDef): boolean =>
  field.kind === "ref-list" || field.kind === "rows";

/** A list field's value as a list: anything else (none, a stray value) is the empty list. */
const listOf = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : [];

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

/** Whether a value counts as empty: null, undefined, text of blanks or the empty list. */
const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0);

/** A field's value when it has none. */
const emptyOf = (field: FieldDef): false | null | never[] =>
  field.kind === "boolean" ? false : isListKind(field) ? [] : null;

/**
 * Whether the form asks a field now: always, or while the field its `visibleWhen` names has one of
 * its values. engine-kit 2.8's `isFieldVisible`, written here so a page need not carry engine-kit
 * (a test holds the two the same).
 */
const isAsked = (
  { visibleWhen }: Pick<FieldDef, "visibleWhen">,
  values: FormValues
): boolean => {
  if (visibleWhen === undefined) return true;
  const value = values[visibleWhen.field] ?? null;
  const { is } = visibleWhen;
  return typeof is === "boolean"
    ? (value ?? false) === is
    : (typeof is === "string" ? [is] : is).includes(value as string);
};

/**
 * The values a new record's form opens with: each field's default, a boolean false, a list
 * field the empty list, else empty.
 */
const initialValues = (definition: AnyRecordDefinition): FormValues =>
  Object.fromEntries(
    Object.entries(definition.fields).map(([key, field]) => [
      key,
      field.default ?? emptyOf(field),
    ])
  );

/** A row's values as the form edits them (only the definition's fields). */
const valuesOf = (
  definition: AnyRecordDefinition,
  row: Readonly<Record<string, unknown>>
): FormValues =>
  Object.fromEntries(
    Object.entries(definition.fields).map(([key, field]) => {
      const value = row[key] ?? (isListKind(field) ? [] : null);
      // A phone is kept in E.164; the form shows it as people write it ("0532 123 45 67"), and
      // the save writes it back (`valuesToSave`).
      return [
        key,
        field.kind === "phone" && typeof value === "string"
          ? (formatPhone(value) ?? value)
          : value,
      ];
    })
  );

/** Whether two values are the same: equal, or lists and rows of the same JSON. */
const sameValue = (a: unknown, b: unknown): boolean =>
  a === b ||
  (typeof a === "object" &&
    typeof b === "object" &&
    a !== null &&
    b !== null &&
    JSON.stringify(a) === JSON.stringify(b));

/** A text emptied by hand is as empty as one never written. */
const filled = (value: unknown): unknown =>
  value === "" || value === undefined ? null : value;

/** Whether two forms hold the same values (a scaled integer, a text, a boolean, a list or null). */
const sameValues = (a: FormValues, b: FormValues): boolean =>
  Object.keys({ ...a, ...b }).every((key) =>
    sameValue(filled(a[key]), filled(b[key]))
  );

/** A new row of a `rows` field: every column empty, a boolean false. */
const emptyRow = (field: RowsField): RowsRow =>
  Object.fromEntries(
    Object.entries(field.columns).map(([name, column]) => [
      name,
      column.kind === "boolean" ? false : null,
    ])
  );

/** A day as `GG.AA.YYYY`, the text form's (and the export's) way. */
const dottedDay = (day: string): string => day.split("-").reverse().join(".");

/**
 * A `rows` cell in engine-kit's text form: a number as the real number it means with a decimal
 * comma (`20`, `12,5`), a day as `GG.AA.YYYY`, a boolean as "Evet" (false: empty), an option as
 * its label; anything else as it is.
 */
const rowsCellText = (
  column: FieldDef,
  value: unknown,
  yes: string,
  label: (text: TextRef) => string,
  names: Readonly<Record<string, string>>
): string => {
  if (column.kind === "boolean") return value === true ? yes : "";
  if (isEmpty(value)) return "";
  if (typeof value === "number")
    return String(
      toNumber(value, column.kind === "number" ? digitsOf(column) : 0)
    ).replace(".", ",");
  if (column.kind === "date" && typeof value === "string")
    return dottedDay(value);
  if (column.kind === "choice")
    return label(
      column.options.find((option) => option.value === value)?.label ??
        String(value)
    );
  // A reference by its name; one not read yet is blank, never its id.
  if (column.kind === "ref") return names[value as string] ?? "";
  return String(value);
};

/**
 * A `rows` field's rows as engine-kit's export writes them (`Kabul | 20; Onarım | 80`): rows
 * separated by `; `, a row's cells by ` | ` in the columns' order, an empty cell keeping its
 * place and trailing empty cells left out.
 */
const rowsText = (
  field: RowsField,
  rows: readonly unknown[],
  yes: string,
  label: (text: TextRef) => string,
  names: Readonly<Record<string, string>> = {}
): string => {
  const columns = Object.entries(field.columns);
  return rows
    .map((row) =>
      columns
        .map(([name, column]) =>
          rowsCellText(
            column as FieldDef,
            (row as RowsRow | null)?.[name],
            yes,
            label,
            names
          )
        )
        .reduce(
          (line, cell, index) =>
            index === 0 ? cell : `${line} |${cell === "" ? "" : ` ${cell}`}`,
          ""
        )
        .replace(/[\s|]+$/, "")
    )
    .join("; ");
};

/** The currency an amount is in when its field says none. */
const BASE_CURRENCY = "TRY";

/** A field as a record has it: an amount's currency is a code, or none. */
type NumberField = Extract<FieldDef, { kind: "number" }>;

/** The code of an amount field's currency; one the record chooses is resolved first. */
const currencyOf = ({ currency }: NumberField): string =>
  typeof currency === "string" ? currency : BASE_CURRENCY;

/**
 * The field as it is on one record: an amount whose currency another field of the record chooses
 * gets the code chosen there (none yet: that field's default, else TRY); any other as it is.
 */
const inRecordCurrency = (
  definition: Pick<AnyRecordDefinition, "fields">,
  key: string,
  values: Readonly<Record<string, unknown>>
): FieldDef => {
  const field = definition.fields[key] as FieldDef;
  if (field.kind !== "number" || typeof field.currency !== "object")
    return field;
  const chooser = field.currency.field;
  const chosen = values[chooser] ?? definition.fields[chooser]?.default;
  return {
    ...field,
    currency:
      typeof chosen === "string" && isCurrencyCode(chosen)
        ? chosen
        : BASE_CURRENCY,
  };
};

/** The digits a number field's integer is shown with: an amount's are its currency's. */
const digitsOf = (field: NumberField): number =>
  field.scale === "kurus"
    ? minorUnitOf(currencyOf(field))
    : SCALE_DIGITS[field.scale];

/**
 * The form's values with one changed. A new currency keeps the amounts as they were typed: 10,50
 * stays 10,50 where the smallest unit has other digits (gold's milligram), never 1,050.
 */
const withValue = (
  definition: Pick<AnyRecordDefinition, "fields">,
  values: FormValues,
  key: string,
  value: unknown
): FormValues => {
  const next: FormValues = { ...values, [key]: value };
  for (const [name, field] of Object.entries(definition.fields)) {
    const amount = values[name];
    if (
      field.kind !== "number" ||
      typeof field.currency !== "object" ||
      field.currency.field !== key ||
      typeof amount !== "number"
    )
      continue;
    next[name] = rescale(
      amount,
      digitsOf(inRecordCurrency(definition, name, values) as NumberField),
      digitsOf(inRecordCurrency(definition, name, next) as NumberField)
    );
  }
  return next;
};

/** What stands beside an amount's box ("TL", "USD", "g has"); none for a plain number. */
const unitOf = (field: NumberField): string | undefined =>
  isMoney(field.scale) || field.currency !== undefined
    ? currencyLabelOf(currencyOf(field))
    : undefined;

/** Whether the scale is an amount of money (an amount, a unit price): "1.234,56 TL". */
const isMoney = (scale: NumberScale): boolean =>
  scale === "kurus" || scale === "price4";

/**
 * Whether a comma before exactly three digits groups thousands in the field ("1,500" is 1.500): an
 * amount in a currency of two minor digits. Gold's milligram keeps it as the decimal mark.
 */
const groupsByComma = (field: NumberField): boolean =>
  isMoney(field.scale) && minorUnitOf(currencyOf(field)) === 2;

/**
 * A number at its scale as a person reads it: an amount or a unit price as money ("1.234,56 TL",
 * "12,3456 TL", the engine's one form), "%12,5", "12,5"; null for a plain integer. `currency` is
 * the amount's (default TRY); a quantity with one is an amount too ("48,5 g has").
 */
const formatNumber = (
  scale: NumberScale | null,
  value: number,
  currency?: string
): string => {
  if (scale === null) return formatScaled(value, 0);
  if (scale === "kurus") return formatMoney(value as Kurus, currency);
  if (scale === "price4")
    return formatPrice(value as Price4, currency ?? BASE_CURRENCY);
  const digits = SCALE_DIGITS[scale];
  const minDecimals = 0;
  // pct2 2000 → 20 at two digits; ppm 17925 → 1,7925 at four.
  const text = formatScaled(value, digits, { minDecimals });
  if (isPercent(scale)) return `%${text}`;
  return currency === undefined ? text : `${text} ${currencyLabelOf(currency)}`;
};

/**
 * A number field's value as it reads: at its scale, an `integer` grouped by three unless its
 * `grouping` is false (a model year reads "2019").
 */
const formatFieldNumber = (
  field: Extract<FieldDef, { kind: "number" | "integer" }>,
  value: number
): string =>
  field.kind === "integer" && field.grouping === false
    ? String(value)
    : field.kind === "number"
      ? formatNumber(
          field.scale,
          value,
          field.currency === undefined ? undefined : currencyOf(field)
        )
      : formatNumber(null, value);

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

/** A wall clock (engine-kit 1.4's `wall-time`): the company's day and time, never UTC. */
const WALL_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;

/** Whether the value is a wall clock: a calendar day and a time of day (`2026-12-13T09:30`). */
const isWallTime = (value: unknown): value is string => {
  const parts = typeof value === "string" ? WALL_TIME.exec(value) : null;
  return (
    parts !== null &&
    isCalendarDate(parts[1] as string) &&
    isTimeOfDay(parts[2])
  );
};

/**
 * A wall clock from an `<input type="datetime-local">` value as it is (no time zone: the
 * company's clock); seconds left out; null for none.
 */
const fromWallInput = (text: string): string | null =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.exec(text)?.[0] ?? null;

/** How a field's value reads in a list cell, a comparison or a print: "–" for none. */
const displayValue = (
  field: FieldDef,
  value: unknown,
  texts: RecordTexts["values"],
  /** A label as shown: its term, or the text (`RecordTerms.label`). */
  label: (text: TextRef) => string,
  /** The `ref` field's display text, from the row (`<field>__display`); a `rows` field's names by id. */
  display?: unknown
): string => {
  if (isEmpty(value)) return texts.empty;
  switch (field.kind) {
    case "number":
    case "integer":
      return typeof value === "number"
        ? formatFieldNumber(field, value)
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
    case "wall-time":
      // "13.12.2026 09:30": the day as a date reads, the time as written.
      return isWallTime(value)
        ? `${formatDay(value.slice(0, 10))} ${value.slice(11)}`
        : String(value);
    case "choice": {
      const option = field.options.find((item) => item.value === value);
      return option === undefined ? String(value) : label(option.label);
    }
    case "ref":
      return typeof display === "string" && display !== ""
        ? display
        : String(value);
    case "ref-list":
      // The names `useRefLabels` read, joined as engine-kit's export joins them.
      return typeof display === "string" && display !== ""
        ? display
        : listOf(value).map(String).join(", ");
    case "rows":
      return Array.isArray(value)
        ? rowsText(
            field,
            value,
            texts.yes,
            label,
            display as Record<string, string> | undefined
          )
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

/** A refused cell of a `rows` field: its row (from 0), its column's name and why. */
type RowsCellProblem = { row: number; column: string; message: string };

/** The text of a label as written: a term's key when no resolver is given. */
const plainLabel = (text: TextRef): string =>
  typeof text === "string" ? text : text.term;

/**
 * Why a `rows` field's rows cannot be saved, cell by cell in reading order, each sentence naming
 * its row (from 1) and, through the cell's own sentence, its column (`2. satır: Pay boş …`): a required column left empty, and each cell
 * checked as a field of its column's kind. Too many rows is the field's problem, not a cell's.
 */
const rowsProblems = (
  field: RowsField,
  value: unknown,
  texts: RecordTexts["validation"],
  label: (text: TextRef) => string = plainLabel
): RowsCellProblem[] =>
  listOf(value).flatMap((row, index) =>
    Object.entries(field.columns).flatMap(([name, column]) => {
      const columnLabel = label(column.label);
      const problem = fieldProblem(
        column as FieldDef,
        columnLabel,
        (row as RowsRow | null)?.[name],
        texts
      );
      return problem === null
        ? []
        : [
            {
              row: index,
              column: name,
              message: texts.rowsCell(index + 1, problem),
            },
          ];
    })
  );

/**
 * Why a field's value cannot be saved, in a sentence that says what to do; null when it can.
 * The checks are the data contract's: required, length, the scale's bounds, a calendar date, an
 * instant, a time of day, a choice from the list, and tr's checks of a phone, an IBAN, a tax
 * number and an identity number; a `rows` field's row count and its first refused cell
 * (`rowsProblems`, its column labels read by `resolve`).
 */
function fieldProblem(
  field: FieldDef,
  label: string,
  value: unknown,
  texts: RecordTexts["validation"],
  resolve?: (text: TextRef) => string
): string | null {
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
      // A bound left out is the contract's: no negative amount unless the field allows it.
      const min = field.min ?? 0;
      if (value < min)
        return texts.tooSmall(label, formatFieldNumber(field, min));
      if (field.max !== undefined && value > field.max)
        return texts.tooLarge(label, formatFieldNumber(field, field.max));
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
    case "wall-time":
      return isWallTime(value) ? null : texts.date(label);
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
    case "rows": {
      const max = field.maxRows ?? MAX_ROWS;
      if (listOf(value).length > max) return texts.rowsTooMany(label, max);
      return rowsProblems(field, value, texts, resolve)[0]?.message ?? null;
    }
    default:
      return null;
  }
}

/**
 * A `rows` field's row as main stores it: every column and only those, text trimmed, an empty
 * cell null, a boolean false when not true.
 */
const rowToSave = (field: RowsField, row: unknown): RowsRow =>
  Object.fromEntries(
    Object.entries(field.columns).map(([name, column]) => {
      const cell = (row as RowsRow | null)?.[name];
      if (column.kind === "boolean") return [name, cell === true];
      const text = typeof cell === "string" ? cell.trim() : cell;
      return [name, text === "" || text === undefined ? null : text];
    })
  );

/**
 * The form's values as main stores them: a `ref-list`'s distinct ids, a `rows` field's rows
 * (`rowToSave`), text trimmed, an empty text null, a phone in E.164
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
    // A field that is not asked keeps nothing, also what was typed before it was hidden.
    const value = isAsked(field, values) ? values[key] : emptyOf(field);
    if (field.kind === "ref-list") {
      saved[key] = [...new Set(listOf(value))];
      continue;
    }
    if (field.kind === "rows") {
      saved[key] = listOf(value).map((row) => rowToSave(field, row));
      continue;
    }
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

export type { FormValues, RowsCellProblem, RowsField, RowsRow };
export {
  groupsByComma,
  digitsOf,
  displayValue,
  emptyRow,
  fieldProblem,
  formatNumber,
  fromLocalInput,
  fromWallInput,
  initialValues,
  inRecordCurrency,
  isAsked,
  isEmpty,
  isPercent,
  MAX_ROWS,
  rowsProblems,
  rowsText,
  sameValues,
  isMoney,
  SCALE_DIGITS,
  toLocalInput,
  unitOf,
  valuesOf,
  valuesToSave,
  withValue,
};
