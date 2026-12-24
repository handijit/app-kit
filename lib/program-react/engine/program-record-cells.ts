import { useRecordCells } from "@handijitcom/app-kit/records";
import type {
  CellRow,
  RecordCell,
  RecordCellsOptions,
} from "@handijitcom/app-kit/records";

import { useRecordParts } from "./record-parts";

/**
 * The editable cells of a list over the engine's record (8.20): `cells("phone")` gives a
 * `DataTable` column its `edit`, or `readOnly` with the reason the definition gives. A cell is
 * checked and written as the record's form is.
 * @example
 * const cells = useProgramRecordCells("party.account", { onChanged: list.reload });
 * columns = [{ key: "phone", label: "Telefon", render, ...cells("phone") }];
 */
const useProgramRecordCells = <Row extends CellRow = CellRow>(
  record: string,
  options: Pick<RecordCellsOptions, "canWrite" | "onChanged"> = {}
): ((key: string) => RecordCell<Row>) =>
  useRecordCells<Row>({ ...useRecordParts(record), ...options });

export { useProgramRecordCells };
