import type { FieldIssue } from "@handijitcom/data";

import type { RecordRow } from "../client";
import type { AnyRecordDefinition, RowOf } from "../definition";
import {
  fieldProblem,
  inRecordCurrency,
  isAsked,
  valuesToSave,
} from "../fields/values";
import type { FormValues } from "../fields/values";
import type { RecordTerms } from "../terms";
import type { RecordTexts } from "../texts";

type CheckedValues = {
  /** Field key → why its value cannot be saved. */
  fields: Record<string, string>;
  /** What the domain's own rule says; asked only when every field is right. */
  issues: readonly FieldIssue[];
};

/**
 * The one check before a save, of a form, a dialog and a cell: the asked fields among `keys` by
 * their kinds, then the definition's rules, so their sentence comes before main is asked.
 */
const checkValues = ({
  definition,
  terms,
  texts,
  values,
  row,
  keys = Object.keys(definition.fields),
}: {
  definition: AnyRecordDefinition;
  terms: Pick<RecordTerms, "label">;
  texts: RecordTexts["validation"];
  values: FormValues;
  /** The record being changed; null for a new one. */
  row: RecordRow | null;
  keys?: readonly string[];
}): CheckedValues => {
  const fields: Record<string, string> = {};
  for (const key of keys) {
    const field = inRecordCurrency(definition, key, values);
    if (field.readOnly === true || !isAsked(field, values)) continue;
    const problem = fieldProblem(
      field,
      terms.label(field.label),
      values[key],
      texts,
      terms.label
    );
    if (problem !== null) fields[key] = problem;
  }
  if (Object.keys(fields).length > 0 || definition.rules === undefined)
    return { fields, issues: [] };
  const candidate = {
    id: row?.id ?? "",
    version: row?.version ?? 0,
    created_at: row?.created_at ?? "",
    updated_at: row?.updated_at ?? "",
    deleted_at: null,
    ...valuesToSave(definition, values),
  } as RowOf;
  return {
    fields,
    issues: definition.rules(candidate, { isNew: row === null, previous: row }),
  };
};

export type { CheckedValues };
export { checkValues };
