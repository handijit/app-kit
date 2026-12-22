import { useMemo } from "react";

import type { RecordRow } from "../client";
import type { FieldDef, RecordDefinition } from "../definition";
import { rowsNamesOf, useRefLabels } from "../list/use-ref-labels";
import type { RefDisplay, RefLabels } from "../list/use-ref-labels";

/**
 * A `ref-list` field's names by id, each read alone (`RefDisplay` joins them); an id not read yet
 * is left out.
 */
const namesOf = (
  refDisplay: RefDisplay,
  key: string,
  field: FieldDef | undefined,
  row: Readonly<Record<string, unknown>>
): Record<string, string> => {
  if (field?.kind === "rows") return rowsNamesOf(refDisplay, key, field, row);
  const ids = Array.isArray(row[key]) ? (row[key] as unknown[]) : [];
  return Object.fromEntries(
    ids.flatMap((id) => {
      const name = refDisplay(key, { [key]: [id] });
      return name === undefined ? [] : [[id, name]];
    })
  );
};

type FormRefNames = {
  /** A `ref` field's name: the row's, else the form's current value's (a preset one too). */
  display: (key: string) => string | undefined;
  /** A `ref-list` field's names by id, or those of a `rows` field's references, from the row and the form's current value. */
  displays: (key: string) => Record<string, string>;
};

/**
 * 6.0.1: the names of a form's references, a new form's preset ones (`initial`) included. They
 * come from the row, from `<field>__display` given with the values, from the program's
 * `refDisplay`, and else are read through `refLabels` when the form opens. A name not known yet is
 * "Yükleniyor…" in the picker, never the id.
 */
const useFormRefNames = (
  definition: Pick<RecordDefinition, "fields">,
  row: RecordRow | null,
  values: Readonly<Record<string, unknown>>,
  refDisplay: RefDisplay,
  refLabels: RefLabels | undefined
): FormRefNames => {
  const rows = useMemo(() => [values as RecordRow], [values]);
  const read = useRefLabels(definition, rows, refLabels);
  const named: RefDisplay = (key, source) =>
    refDisplay(key, source) ?? read(key, source);
  return {
    display: (key) =>
      (row === null ? undefined : named(key, row)) ?? named(key, values),
    displays: (key) => ({
      ...(row === null ? {} : namesOf(named, key, definition.fields[key], row)),
      ...namesOf(named, key, definition.fields[key], values),
    }),
  };
};

export type { FormRefNames };
export { namesOf, useFormRefNames };
