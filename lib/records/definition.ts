// The record types the screen reads, from engine-kit, kept in one module so every file of the
// entry names them the same way.
import type { FieldIssue } from "@handijitcom/data";
import type {
  RecordDefinition,
  RowOf,
  RuleContext,
} from "@handijitcom/engine-kit";

/**
 * A record's definition whatever its fields: `RecordDefinition<F>` of any `F` fits (TypeScript
 * holds the alias invariant in `F`, since its keys name the columns, the sort and the title; read
 * property by property, a record of its own fields is a record).
 */
type AnyRecordDefinition = Omit<RecordDefinition, "rules" | "sample"> & {
  rules?(row: RowOf, context: RuleContext): readonly FieldIssue[];
};

export type { AnyRecordDefinition };
export type {
  FieldDef,
  FieldMap,
  FilterDef,
  FilterValue,
  ListColumn,
  NumberScale,
  RecordAnswer,
  RecordBulkReport,
  RecordClient,
  RecordDefinition,
  RecordExportTable,
  RecordImportChoice,
  RecordImportReport,
  RecordImportRequest,
  RecordPrintModel,
  RecordPrintRequest,
  RecordQuery,
  RowOf,
  TextRef,
} from "@handijitcom/engine-kit";
