import { rowOf, useRecordCells } from "@handijitcom/app-kit/records";
import type {
  CellRow,
  RecordCell,
  RecordCellsOptions,
} from "@handijitcom/app-kit/records";

import { useContext } from "react";

import { CellSavesContext } from "./cell-saves";
import { useRecordParts } from "./record-parts";

/**
 * The editable cells of a list over the engine's record (8.20): `cells("phone")` gives a
 * `DataTable` column its `edit`, or `readOnly` with the reason the definition gives. A cell is
 * checked and written as the record's form is. What a reference offers is `EngineProvider`'s
 * `refFilters`, the form's too; `refFilters` here adds to them. A row that leaves its filter by what
 * was written in it stays in its `useMoreList` until the list is asked something else (8.22).
 * @example
 * const cells = useProgramRecordCells("party.account", { onChanged: list.reload });
 * columns = [{ key: "phone", label: "Telefon", render, ...cells("phone") }];
 */
const useProgramRecordCells = <Row extends CellRow = CellRow>(
  record: string,
  {
    refFilters,
    onChanged,
    ...options
  }: Pick<RecordCellsOptions, "canWrite" | "onChanged" | "refFilters"> = {}
): ((key: string) => RecordCell<Row>) => {
  const parts = useRecordParts(record, refFilters);
  const saves = useContext(CellSavesContext);
  return useRecordCells<Row>({
    ...parts,
    ...options,
    onChanged: (row) => {
      saves.tell({
        id: row.id,
        read: () =>
          parts.client
            .get(row.id)
            .then((answer) => {
              const now = rowOf(answer);
              // A merged card answers as the one that stayed.
              return now.id === row.id && now.deleted_at === null ? now : null;
            })
            .catch(() => null),
      });
      return onChanged?.(row);
    },
  });
};

export { useProgramRecordCells };
