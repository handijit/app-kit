import {
  DATA_TEXTS,
  isServiceError,
  isServiceFailure,
  ServiceError,
  serviceErrorFrom,
} from "@handijitcom/data";
import type { WireCell } from "@handijitcom/data";
import { recordChannelNames } from "@handijitcom/engine-kit";

import type {
  AnyRecordDefinition,
  FieldMap,
  RecordAnswer,
  RecordClient,
  RecordDefinition,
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
  search: string,
  /** 8.21: the field's own filters (`refFilters`), as the referenced record's list takes them. */
  filters?: Readonly<Record<string, unknown>>
) => Promise<readonly RefOption[]>;

/** A spreadsheet main read for an import: the header row and the data rows as they cross IPC. */
type ImportSheet = {
  fileName: string;
  headers: readonly string[];
  rows: readonly (readonly WireCell[])[];
  /** The sheet's row number of the first data row. Default 2. */
  firstRow?: number;
  /**
   * 7.10: every sheet with rows of a workbook that has more than one, in its order; the user picks
   * which one is read. The one whose headers fit the record best is offered first.
   */
  sheets?: readonly ImportSheetPart[];
};

/** One sheet of a workbook. */
type ImportSheetPart = {
  name: string;
  headers: readonly string[];
  rows: readonly (readonly WireCell[])[];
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
  /** What it says beside its sentence (`accept`: the word a yes is sent back with); empty if nothing. */
  readonly details: Readonly<Record<string, unknown>>;

  constructor(refusal: {
    code: string;
    message: string;
    fields?: readonly { field: string; message: string }[];
    details?: Readonly<Record<string, unknown>>;
  }) {
    super(refusal.message);
    this.name = "RecordRefusal";
    this.code = refusal.code;
    this.fields = refusal.fields ?? [];
    this.details = refusal.details ?? {};
  }
}

/** The answer's row, or its refusal thrown. */
const rowOf = (answer: RecordAnswer): RecordRow => {
  if (answer.ok) return answer.row as RecordRow;
  throw new RecordRefusal(answer);
};

/** An answer that is not a refusal, or the refusal thrown (8.6). */
const answered = <T>(answer: T): T => {
  if ((answer as { ok?: unknown } | null)?.ok !== false) return answer;
  throw new RecordRefusal(answer as never);
};

/** Whether a failure is main's refusal with this code (`VERSION_CONFLICT`). */
const isRefusal = (cause: unknown, code?: string): cause is RecordRefusal =>
  cause instanceof RecordRefusal && (code === undefined || cause.code === code);

/** Sends one operation to main: the program's bridge (`window.desktop.invoke`). */
type RecordInvoke = (channel: string, input?: unknown) => Promise<unknown>;

/** The client's methods by the channel action each one calls. */
const METHODS = {
  list: "list",
  get: "get",
  save: "save",
  remove: "remove",
  restore: "restore",
  bulkUpdate: "bulk-update",
  bulkRemove: "bulk-remove",
  export: "export",
  importPreview: "import-preview",
  importCommit: "import-commit",
  importUndo: "import-undo",
  print: "print",
} as const;

/** The actions whose answer has no refusal in its type: one that comes is thrown. */
const PLAIN_ACTIONS: ReadonlySet<string> = new Set([
  "list",
  "export",
  "import-preview",
  "import-undo",
  "print",
]);

/**
 * A failure as it crossed IPC, in its shape (`{ name, code, message, fields, details }`): a
 * `ServiceError`, also one sent as plain data, rebuilt with its name and code. Anything else is
 * a fault and is left as it is.
 */
const failureOf = (cause: unknown): unknown =>
  isServiceError(cause)
    ? cause
    : isServiceFailure(cause)
      ? serviceErrorFrom(cause)
      : cause;

/**
 * A record's client over its channels (ORTAK §10: `<channel>:list`, `get`, `save`, `remove`,
 * `restore` and what the definition declares), what `RecordScreen` takes: each method invokes
 * its channel with the input as it is. A refusal comes back as the channel answers it
 * (`{ ok: false, … }`), thrown as a `RecordRefusal` by a list, an export, a dry run, an undo and a
 * print, whose answers have no place for one (8.6); a thrown failure rejects as a `ServiceError`. An action the record does
 * not declare (an import, a bulk update) rejects as `UNKNOWN_METHOD` with nothing sent.
 */
const createRecordClient = <F extends FieldMap = FieldMap>(
  definition: RecordDefinition<F> | AnyRecordDefinition,
  invoke: RecordInvoke
): RecordClient<F> => {
  const names = recordChannelNames(definition as RecordDefinition) as Readonly<
    Record<string, string | undefined>
  >;
  const call =
    (action: string) =>
    async (input?: unknown): Promise<never> => {
      const channel = names[action];
      if (channel === undefined)
        throw new ServiceError(
          DATA_TEXTS.service.unknownMethod,
          "UNKNOWN_METHOD",
          {
            details: { record: definition.id, action },
          }
        );
      try {
        const answer = await invoke(channel, input);
        return (PLAIN_ACTIONS.has(action) ? answered(answer) : answer) as never;
      } catch (cause) {
        throw failureOf(cause);
      }
    };
  return Object.freeze(
    Object.fromEntries(
      Object.entries(METHODS).map(([method, action]) => [method, call(action)])
    )
  ) as unknown as RecordClient<F>;
};

export type {
  ImportSheet,
  ImportSheetPart,
  RecordFiles,
  RecordInvoke,
  RecordRow,
  RefOption,
  RefOptions,
};
export { answered, createRecordClient, isRefusal, RecordRefusal, rowOf };
