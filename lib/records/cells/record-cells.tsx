import { failureText } from "@handijitcom/app-kit";
import { useReadOnly } from "@handijitcom/app-kit/react";
import {
  checkCell,
  dateCell,
  numberCell,
  searchCell,
  selectCell,
  textCell,
} from "@handijitcom/ui";
import type { DataTableCellEdit, DataTableColumn } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { isRefusal, rowOf } from "../client";
import type { RecordRow, RefOptions } from "../client";
import type {
  AnyRecordDefinition,
  FieldDef,
  RecordClient,
} from "../definition";
import { filteredOptions } from "../fields/ref-filters";
import type { RefFilters } from "../fields/ref-filters";
import { useRefSearch } from "../fields/use-ref-search";
import {
  digitsOf,
  displayValue,
  fromLocalInput,
  fromWallInput,
  inRecordCurrency,
  isAsked,
  isMoney,
  isPercent,
  sameValues,
  toLocalInput,
  unitOf,
  valuesOf,
  valuesToSave,
  withValue,
} from "../fields/values";
import { isFinal } from "../final";
import { checkValues } from "../form/check-values";
import type { RefLabels } from "../list/use-ref-labels";
import type { RecordTerms } from "../terms";
import { useRecordTexts } from "../texts";

/** A row of a list as the engine reads it: the record's fields, some or all, by their names. */
type CellRow = Readonly<Record<string, unknown>> & { readonly id: string };

/** What a column takes from its field: how its cells are edited, or why they are not. */
type RecordCell<Row> = Pick<DataTableColumn<Row>, "edit" | "readOnly">;

type RecordCellsOptions = {
  definition: AnyRecordDefinition;
  terms: RecordTerms;
  client: Pick<RecordClient, "get" | "save">;
  /** The choices of `ref` fields. */
  options?: RefOptions;
  /** 8.21: which records the references offer, by field key (`{ owner: { active: true } }`). */
  refFilters?: RefFilters;
  /** The names of the records `ref` fields point at. */
  refLabels?: RefLabels;
  /**
   * The user may write the record (`permissions.write`). Default true; the read-only mode of a
   * license closes every cell by itself.
   */
  canWrite?: boolean;
  /**
   * The rows are out of date: a cell was saved, or its value had changed elsewhere (`row` is the
   * record as it is now). Read the list again; what it returns is waited for.
   */
  onChanged?: (row: RecordRow) => void | Promise<void>;
};

type Save<Row> = (row: Row, value: unknown) => Promise<string | null>;

/** An optional choice taken back. */
const NONE = "";

const textOf = (value: unknown): string =>
  typeof value === "string" ? value : "";
const idOf = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/** The cell of a reference: its choices are searched in main, the first ones when it opens. */
const RefCell = <Row extends CellRow>({
  name,
  field,
  draw,
  slot,
  options,
  refLabels,
  onSave,
}: {
  name: string;
  field: Extract<FieldDef, { kind: "ref" }>;
  /** `searchCell` over what this cell found. */
  draw: typeof searchCell<Row>;
  slot: Parameters<DataTableCellEdit<Row>["draw"]>[0];
  options: RefOptions;
  refLabels: RefLabels | undefined;
  onSave: Save<Row>;
}): ReactElement => {
  const words = useRecordTexts().form;
  const { found, isLoading, onSearch } = useRefSearch(field.record, options);
  const [read, setRead] = useState<ReadonlyMap<string, string>>(new Map());
  const id = idOf(slot.row[name]);
  const open = (): void => {
    onSearch("");
    if (id === null || refLabels === undefined || nameOf(slot.row) !== "")
      return;
    refLabels(field.record, [id])
      .then(setRead)
      .catch(() => undefined);
  };
  const nameOf = (row: Row): string => {
    const held = idOf(row[name]) ?? "";
    return textOf(row[`${name}__display`]) || (read.get(held) ?? "");
  };
  return (
    <div onClickCapture={found.length === 0 ? open : undefined}>
      {draw({
        value: (row) => idOf(row[name]),
        valueLabel: (row) => nameOf(row) || words.nameLoading,
        options: found,
        onSearch,
        isLoading,
        isClearable: field.required !== true,
        labels: {
          placeholder: words.choose,
          searchPlaceholder: words.searchChoice,
          emptyMessage: words.noChoice,
          clearLabel: words.clear,
        },
        onSave,
        set: (row, value, option): Row => ({
          ...row,
          [name]: value,
          [`${name}__display`]: option?.label ?? null,
        }),
      }).draw(slot)}
    </div>
  );
};

/**
 * A list's cells from the record's definition (8.20): `cells("phone")` gives a `DataTable` column
 * its `edit`, or `readOnly` with the reason. A cell is saved through the form's own way: the record
 * is read again, the one value put in it, checked as the form checks it and written by the
 * record's `save` channel.
 *
 * Closed, never guessed open: a field main fills (`computed`), the record's name, a list or a long
 * text (`page`), a document without a `final` field to say when it closes (`final`). In a row: a
 * final document, a deleted record, a field that is not asked, and a value or a deciding field the
 * row does not carry.
 */
const useRecordCells = <Row extends CellRow = CellRow>({
  definition,
  terms,
  client,
  options,
  refFilters,
  refLabels,
  canWrite = true,
  onChanged,
}: RecordCellsOptions): ((key: string) => RecordCell<Row>) => {
  const texts = useRecordTexts();
  const isReadOnly = useReadOnly() !== null;

  const saver =
    (key: string): Save<Row> =>
    async (row, value) => {
      try {
        const now = rowOf(await client.get(row.id));
        const held = valuesOf(definition, now);
        const seen = valuesOf(definition, row);
        if (!sameValues({ [key]: held[key] }, { [key]: seen[key] })) {
          await onChanged?.(now);
          return texts.cells.changed(
            displayValue(
              inRecordCurrency(definition, key, now),
              now[key],
              texts.values,
              terms.label,
              now[`${key}__display`]
            )
          );
        }
        const values = withValue(definition, held, key, value);
        const { fields, issues } = checkValues({
          definition,
          terms,
          texts: texts.validation,
          values,
          row: now,
          keys: [key],
        });
        const problem =
          fields[key] ?? issues.map((issue) => issue.message).join(" ");
        if (problem !== "") return problem;
        const saved = rowOf(
          await client.save({
            ...valuesToSave(definition, values),
            id: now.id,
            version: now.version,
          })
        );
        await onChanged?.(saved);
        return null;
      } catch (cause) {
        const issue = isRefusal(cause)
          ? cause.fields.find(({ field }) => field === key)
          : undefined;
        return issue?.message ?? failureText(texts.form.saveFailed, cause);
      }
    };

  /** The editor of a field on one row: an amount's digits and unit are its currency's. */
  const editorOf = (
    key: string,
    field: FieldDef
  ): DataTableCellEdit<Row> | undefined => {
    const save = saver(key);
    const own = {
      onSave: save,
      set: (row: Row, value: unknown): Row => ({ ...row, [key]: value }),
    };
    const numeric = (row: Row): number | null =>
      typeof row[key] === "number" ? row[key] : null;
    const clock = (
      type: "datetime-local" | "time",
      read: (value: unknown) => string,
      write: (text: string) => string | null
    ): DataTableCellEdit<Row> =>
      dateCell<Row>({
        type,
        value: (row) => read(row[key]) || null,
        onSave: (row, text) => save(row, text === null ? null : write(text)),
        set: (row, text) => own.set(row, text === null ? null : write(text)),
      });
    switch (field.kind) {
      case "text":
        return field.multiline === true
          ? undefined
          : textCell<Row>({
              ...own,
              value: (row) => textOf(row[key]),
              maxLength: field.maxLength,
            });
      case "code":
        return textCell<Row>({
          ...own,
          value: (row) => textOf(row[key]),
          maxLength: field.maxLength,
        });
      case "email":
      case "iban":
      case "vkn":
      case "tckn":
      case "phone":
        return textCell<Row>({
          ...own,
          type:
            field.kind === "phone"
              ? "tel"
              : field.kind === "email"
                ? "email"
                : "text",
          value: (row) => textOf(valuesOf(definition, row)[key]),
        });
      case "number":
        return numberCell<Row>({
          ...own,
          value: numeric,
          scaleDigits: digitsOf(field),
          minFractionDigits: isMoney(field.scale)
            ? Math.min(2, digitsOf(field))
            : 0,
          min: field.min ?? 0,
          max: field.max,
          prefix: isPercent(field.scale) ? "%" : undefined,
          suffix: unitOf(field),
        });
      case "integer":
        return numberCell<Row>({
          ...own,
          value: numeric,
          isGrouped: field.grouping !== false,
          min: field.min ?? 0,
          max: field.max,
        });
      case "date":
        return dateCell<Row>({ ...own, value: (row) => idOf(row[key]) });
      case "time-of-day":
        return clock("time", textOf, (text) => text);
      case "instant":
        return clock("datetime-local", toLocalInput, fromLocalInput);
      case "wall-time":
        return clock("datetime-local", textOf, fromWallInput);
      case "boolean":
        return checkCell<Row>({ ...own, value: (row) => row[key] === true });
      case "choice": {
        const choices = field.options.map((option) => ({
          value: option.value,
          label: terms.label(option.label),
        }));
        return selectCell<Row, string>({
          options:
            field.required === true
              ? choices
              : [{ value: NONE, label: texts.values.empty }, ...choices],
          value: (row) => textOf(row[key]),
          onSave: (row, value) => save(row, idOf(value)),
          set: (row, value) => own.set(row, idOf(value)),
        });
      }
      case "ref":
        return options === undefined
          ? undefined
          : {
              draw: (slot) => (
                <RefCell<Row>
                  name={key}
                  field={field}
                  draw={searchCell<Row>}
                  slot={slot}
                  options={
                    filteredOptions(options, refFilters, key) as RefOptions
                  }
                  refLabels={refLabels}
                  onSave={save}
                />
              ),
            };
      default:
        return undefined;
    }
  };

  /** Whether the row carries what the definition needs to say that the cell is open. */
  const isOpen = (key: string, field: FieldDef, row: Row): boolean => {
    const deciding = [
      key,
      field.visibleWhen?.field,
      definition.final,
      field.kind === "number" && typeof field.currency === "object"
        ? field.currency.field
        : undefined,
    ];
    return (
      deciding.every((name) => name === undefined || name in row) &&
      isAsked(field, row) &&
      !isFinal(definition, row) &&
      (row["deleted_at"] ?? null) === null
    );
  };

  return (key) => {
    const field = definition.fields[key];
    if (field === undefined) return {};
    if (field.readOnly === true) return { readOnly: "computed" };
    if (definition.class === "document" && definition.final === undefined)
      return { readOnly: "final" };
    if (key === definition.title || editorOf(key, field) === undefined)
      return { readOnly: "page" };
    return {
      edit: {
        draw: (slot) => {
          const { row } = slot;
          if (isReadOnly || !canWrite || !isOpen(key, field, row))
            return slot.render(row);
          const editor = editorOf(key, inRecordCurrency(definition, key, row));
          return (editor as DataTableCellEdit<Row>).draw(slot);
        },
      },
    };
  };
};

export type { CellRow, RecordCell, RecordCellsOptions };
export { useRecordCells };
