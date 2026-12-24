import {
  Button,
  Checkbox,
  IconButton,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { FieldChildProps } from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { PlusLg, Trash } from "react-bootstrap-icons";

import type { RefOptions } from "../client";
import type { FieldDef, TextRef } from "../definition";
import { useRecordTexts } from "../texts";
import { filteredOptions } from "./ref-filters";
import type { RefFilters } from "./ref-filters";
import { emptyRow, MAX_ROWS, rowsProblems } from "./values";
import type { RowsField, RowsRow } from "./values";

/** One cell's editor: the control a field of the column's kind takes (`RecordField`'s). */
type CellControl = (
  props: {
    name: string;
    field: FieldDef;
    label: string;
    value: unknown;
    onChange: (value: unknown) => void;
    resolve: (text: TextRef) => string;
    isReadOnly: boolean;
    /** A reference cell's name and its choices. */
    display?: string;
    options?: RefOptions;
  },
  control: FieldChildProps
) => ReactNode;

/** What the table editor of a `rows` field is given. */
type RowsEditorProps = {
  name: string;
  field: RowsField;
  /** The field's label as shown: the table's accessible name. */
  label: string;
  value: unknown;
  onChange: (rows: RowsRow[]) => void;
  resolve: (text: TextRef) => string;
  /** `Field`'s id and aria links (the hint, the field's own problem). */
  control: FieldChildProps;
  /** Whether the cells' problems are shown: the form has found the field wrong. */
  isChecked: boolean;
  isReadOnly: boolean;
  /** The names of the rows' references by id. */
  names?: Readonly<Record<string, string>>;
  /** The choices of a reference column. */
  options?: RefOptions;
  /** Which records a column offers, by `<field>.<column>`. */
  refFilters?: RefFilters | undefined;
  cell: CellControl;
};

/** The rows' keys and the next one to hand out. */
type RowKeys = { list: readonly number[]; next: number };

/** The keys for `count` rows: the same while they fit, else new ones added or the last dropped. */
const fitKeys = (keys: RowKeys, count: number): RowKeys => {
  if (keys.list.length === count) return keys;
  if (keys.list.length > count)
    return { ...keys, list: keys.list.slice(0, count) };
  const added = Array.from(
    { length: count - keys.list.length },
    (_key, index) => keys.next + index
  );
  return { list: [...keys.list, ...added], next: keys.next + added.length };
};

/**
 * A `rows` field (engine-kit 1.7) as a small table: a header of the columns' labels, a row of
 * cells each with the control its column's kind takes, a button that removes the row, and one
 * that adds a row (off at `maxRows`). A new row's first cell takes the focus; a removed row's
 * leaves it on the add button. Once the form has found the field wrong, each refused cell shows
 * its sentence (naming the row and the column) under it, linked to its control.
 */
const RowsEditor = ({
  name,
  field,
  label,
  value,
  onChange,
  resolve,
  control,
  isChecked,
  isReadOnly,
  names = {},
  options,
  refFilters,
  cell,
}: RowsEditorProps): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.form;
  const rows = (Array.isArray(value) ? value : []) as RowsRow[];
  const columns = Object.entries(field.columns);
  const max = field.maxRows ?? MAX_ROWS;
  const problems = new Map(
    (isChecked ? rowsProblems(field, rows, texts.validation, resolve) : []).map(
      (problem) => [`${problem.row}:${problem.column}`, problem.message]
    )
  );
  // Stable keys, so a removed row takes its cells' typing state with it.
  const [keyState, setKeyState] = useState<RowKeys>({ list: [], next: 0 });
  const fitted = fitKeys(keyState, rows.length);
  if (fitted !== keyState) setKeyState(fitted);
  const addRef = useRef<HTMLButtonElement>(null);
  /** A cell's control id: the field's, its row's index and its column's name. */
  const cellId = (index: number, column: string): string =>
    `${control.id}-${String(index)}-${column}`;
  /** Where the focus goes after the next draw: a new row's index, or the add button. */
  const focusTo = useRef<number | "add" | null>(null);
  useEffect(() => {
    const target = focusTo.current;
    if (target === null) return;
    focusTo.current = null;
    // A field has at least one column (engine-kit's defineRecord).
    const element =
      target === "add"
        ? addRef.current
        : document.getElementById(cellId(target, columns[0]?.[0] as string));
    element?.focus();
  });

  const setCell = (index: number, column: string, next: unknown): void =>
    onChange(
      rows.map((row, at) => (at === index ? { ...row, [column]: next } : row))
    );
  const add = (): void => {
    focusTo.current = rows.length;
    onChange([...rows, emptyRow(field)]);
  };
  const remove = (index: number): void => {
    setKeyState((before) => ({
      ...before,
      list: before.list.filter((_key, at) => at !== index),
    }));
    focusTo.current = "add";
    onChange(rows.filter((_row, at) => at !== index));
  };

  return (
    <div
      id={control.id}
      className="hd-record-rows"
      data-testid={`field-${name}`}
    >
      <div className="hd-record-rows__scroll">
        <table
          className="hd-record-rows__table"
          aria-label={label}
          aria-describedby={control["aria-describedby"]}
        >
          <thead>
            <tr>
              {columns.map(([column, def]) => (
                <th key={column} scope="col" data-kind={def.kind}>
                  {resolve(def.label)}
                  {def.required === true && (
                    <span className="hd-record-rows__required">
                      {" "}
                      {words.required}
                    </span>
                  )}
                </th>
              ))}
              {!isReadOnly && (
                <th scope="col">
                  <span className="hd-visually-hidden">{words.rowActions}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={fitted.list[index]}>
                {columns.map(([column, def]) => {
                  const cellName = `${name}.${String(index)}.${column}`;
                  const problem = problems.get(`${index}:${column}`);
                  const errorId = `${cellId(index, column)}-error`;
                  const cellLabel = words.cellLabel(
                    index + 1,
                    resolve(def.label)
                  );
                  const cellControl = {
                    id: cellId(index, column),
                    "aria-label": cellLabel,
                    "aria-invalid": problem !== undefined,
                    "aria-describedby":
                      problem === undefined ? undefined : errorId,
                    required: def.required === true,
                  };
                  const onCell = (next: unknown): void =>
                    setCell(index, column, next);
                  return (
                    <td key={column}>
                      {def.kind === "boolean" ? (
                        <Checkbox
                          {...cellControl}
                          label={
                            <span className="hd-visually-hidden">
                              {cellLabel}
                            </span>
                          }
                          checked={row[column] === true}
                          disabled={isReadOnly}
                          onChange={(event) => onCell(event.target.checked)}
                          data-testid={`field-${cellName}`}
                        />
                      ) : (
                        cell(
                          {
                            name: cellName,
                            field: def as FieldDef,
                            label: cellLabel,
                            value: row[column] ?? null,
                            onChange: onCell,
                            resolve,
                            isReadOnly,
                            display: names[row[column] as string],
                            options: filteredOptions(
                              options,
                              refFilters,
                              `${name}.${column}`
                            ),
                          },
                          cellControl
                        )
                      )}
                      {problem !== undefined && (
                        <p id={errorId} className="hd-record-rows__error">
                          {problem}
                        </p>
                      )}
                    </td>
                  );
                })}
                {!isReadOnly && (
                  <td>
                    <IconButton
                      type="button"
                      icon={<Trash aria-hidden="true" />}
                      label={words.removeRow(index + 1)}
                      size="sm"
                      onClick={() => remove(index)}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!isReadOnly && (
        <Button
          ref={addRef}
          type="button"
          variant={UIVariant.GHOST}
          size={UISize.SMALL}
          disabled={rows.length >= max}
          onClick={add}
        >
          <PlusLg aria-hidden="true" /> {words.addRow}
        </Button>
      )}
    </div>
  );
};

export type { CellControl, RowsEditorProps };
export { RowsEditor };
