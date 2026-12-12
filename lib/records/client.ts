import type { WireCell } from "@handijitcom/data";

import type {
  RecordAnswer,
  RecordExportTable,
  RecordPrintModel,
  RowOf,
} from "./definition";

/**
 * A record as the screen holds it: engine-kit's row (its fields and common columns), and the
 * display text of each `ref` field under `<field>__display` ("Ankara Şubesi" beside
 * `branch_id`) when main sends it, which the list and the form show instead of the id.
 */
type RecordRow = RowOf & Readonly<Record<string, unknown>>;

/** A choice of a `ref` field: the other record's id, its display text and a second line. */
type RefOption = { value: string; label: string; description?: string };

/** The rows of the record a `ref` field names that match what was typed (`record` is its definition's id). */
type RefOptions = (
  record: string,
  search: string
) => Promise<readonly RefOption[]>;

/** A spreadsheet main read for an import: the header row and the data rows as they cross IPC. */
type ImportSheet = {
  fileName: string;
  headers: readonly string[];
  rows: readonly (readonly WireCell[])[];
  /** The sheet's row number of the first data row. Default 2. */
  firstRow?: number;
};

/**
 * What the screen asks of the program beside the record channels: the files and the printer,
 * which only main reaches (its dialogs, `@handijitcom/data/sheet`, the print window). Each one left
 * out hides what needs it.
 */
type RecordFiles = {
  /** Opens the file dialog and reads the sheet (`readSpreadsheet`); null when it was cancelled. */
  pickImport?: () => Promise<ImportSheet | null>;
  /** Writes the export after the save dialog (`exportTables`); null when it was cancelled. */
  saveExport?: (
    table: RecordExportTable,
    format: "xlsx" | "csv"
  ) => Promise<{ fileName: string } | null>;
  /** Renders the print model with its template and prints it in main. */
  print?: (model: RecordPrintModel<RecordRow>) => Promise<unknown>;
};

/** A refusal main answered (`{ ok: false, code, message, fields }`), thrown for the screen to show. */
class RecordRefusal extends Error {
  readonly code: string;
  readonly fields: readonly { field: string; message: string }[];

  constructor(refusal: {
    code: string;
    message: string;
    fields: readonly { field: string; message: string }[];
  }) {
    super(refusal.message);
    this.name = "RecordRefusal";
    this.code = refusal.code;
    this.fields = refusal.fields;
  }
}

/** The answer's row, or its refusal thrown. */
const rowOf = (answer: RecordAnswer): RecordRow => {
  if (answer.ok) return answer.row as RecordRow;
  throw new RecordRefusal(answer);
};

/** Whether a failure is main's refusal with this code (`VERSION_CONFLICT`). */
const isRefusal = (cause: unknown, code?: string): cause is RecordRefusal =>
  cause instanceof RecordRefusal && (code === undefined || cause.code === code);

export type { ImportSheet, RecordFiles, RecordRow, RefOption, RefOptions };
export { isRefusal, RecordRefusal, rowOf };
