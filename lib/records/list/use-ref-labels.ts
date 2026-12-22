import { useCallback, useEffect, useRef, useState } from "react";

import type { RecordRow } from "../client";
import type { FieldDef, RecordDefinition } from "../definition";

/**
 * The display texts of the records a `ref` or `ref-list` field names, by id (`Rize Çay A.Ş.` for `s1`): the
 * other record's `get` or a list read by ids. Ids it does not answer stay as they are.
 */
type RefLabels = (
  record: string,
  ids: readonly string[]
) => Promise<ReadonlyMap<string, string>>;

/**
 * A `ref` field's display text in a row: main's `<field>__display`, else the one read. A
 * `ref-list` field's: the names of its ids joined by ", " (an id not read yet as it is), or
 * undefined while none is read.
 */
type RefDisplay = (
  key: string,
  row: Readonly<Record<string, unknown>>
) => string | undefined;

/** One reference a definition's rows hold: its key, its field and its ids in a row. */
type HeldRef = {
  readonly key: string;
  readonly field: Extract<FieldDef, { kind: "ref" | "ref-list" }>;
  readonly idsIn: (
    row: Readonly<Record<string, unknown>>
  ) => readonly unknown[];
};

/**
 * The references of a definition: its `ref` and `ref-list` fields, and a `rows` field's `ref`
 * columns under `<field>.<column>` (engine-kit 2.3).
 */
const heldRefs = (fields: RecordDefinition["fields"]): HeldRef[] =>
  Object.entries(fields).flatMap(([key, field]): HeldRef[] => {
    if (field.kind === "ref" || field.kind === "ref-list")
      return [{ key, field, idsIn: (row) => idsOf(row[key]) }];
    if (field.kind !== "rows") return [];
    return Object.entries(field.columns).flatMap(([column, def]): HeldRef[] =>
      def.kind === "ref"
        ? [
            {
              key: `${key}.${column}`,
              field: def,
              idsIn: (row) =>
                idsOf(row[key]).map(
                  (cells) =>
                    (cells as Record<string, unknown> | null | undefined)?.[
                      column
                    ]
                ),
            },
          ]
        : []
    );
  });

/** A row's names of a `rows` field's references by id, read through `refDisplay`. */
const rowsNamesOf = (
  refDisplay: RefDisplay,
  key: string,
  field: FieldDef,
  row: Readonly<Record<string, unknown>>
): Record<string, string> =>
  Object.fromEntries(
    heldRefs({ [key]: field }).flatMap((held) =>
      held.idsIn(row).flatMap((id) => {
        const name = refDisplay(held.key, { [held.key]: id });
        return name === undefined ? [] : [[id as string, name]];
      })
    )
  );

/** What `displayValue` shows a field's references by: the name, or a `rows` field's names by id. */
const shownRefs = (
  refDisplay: RefDisplay,
  key: string,
  field: FieldDef,
  row: Readonly<Record<string, unknown>>
): string | Record<string, string> | undefined =>
  field.kind === "rows"
    ? rowsNamesOf(refDisplay, key, field, row)
    : refDisplay(key, row);

/** The ids a `ref` or `ref-list` field's value names. */
const idsOf = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : [value];

/**
 * The names of the records the rows' `ref` and `ref-list` fields point at, read once per id and kept: a row
 * that carries `<field>__display` needs no read; the rest are asked of `labels` together, one
 * call per referenced record.
 */
const useRefLabels = (
  definition: Pick<RecordDefinition, "fields">,
  rows: readonly RecordRow[],
  labels: RefLabels | undefined
): RefDisplay => {
  const [known, setKnown] = useState<
    ReadonlyMap<string, ReadonlyMap<string, string>>
  >(new Map());
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (labels === undefined) return;
    const wanted = new Map<string, Set<string>>();
    for (const { key, field, idsIn } of heldRefs(definition.fields)) {
      for (const row of rows) {
        if (row[`${key}__display`] !== undefined) continue;
        for (const id of idsIn(row)) {
          if (typeof id !== "string") continue;
          const token = `${field.record}\u0000${id}`;
          if (asked.current.has(token)) continue;
          asked.current.add(token);
          wanted.set(
            field.record,
            (wanted.get(field.record) ?? new Set()).add(id)
          );
        }
      }
    }
    for (const [record, ids] of wanted)
      labels(record, [...ids])
        .then((found) => {
          setKnown((before) => {
            const after = new Map(before);
            after.set(
              record,
              new Map([...(before.get(record) ?? []), ...found])
            );
            return after;
          });
        })
        // An id whose name could not be read shows as the id; it is not asked again.
        .catch(() => undefined);
  }, [definition, rows, labels]);

  return useCallback<RefDisplay>(
    (key, row) => {
      const given = row[`${key}__display`];
      if (typeof given === "string") return given;
      const field = heldRefs(definition.fields).find(
        (held) => held.key === key
      )?.field;
      const id = row[key];
      if (field?.kind === "ref-list" && Array.isArray(id)) {
        const names = known.get(field.record);
        return id.some((item) => names?.has(item as string) === true)
          ? id.map((item) => names?.get(item as string) ?? item).join(", ")
          : undefined;
      }
      return field?.kind === "ref" && typeof id === "string"
        ? known.get(field.record)?.get(id)
        : undefined;
    },
    [definition, known]
  );
};

export type { RefDisplay, RefLabels };
export { rowsNamesOf, shownRefs, useRefLabels };
