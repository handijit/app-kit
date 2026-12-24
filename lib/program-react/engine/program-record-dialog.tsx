import { RecordFormDialog } from "@handijitcom/app-kit/records";
import type {
  RecordFormDialogProps,
  RecordRow,
} from "@handijitcom/app-kit/records";
import type { ReactElement } from "react";

import { useRecordParts } from "./record-parts";

type ProgramRecordDialogProps = Pick<
  RecordFormDialogProps,
  | "fields"
  | "omitted"
  | "initial"
  | "title"
  | "description"
  | "footerNote"
  | "size"
  | "more"
  | "hints"
  | "spans"
  | "renderField"
  | "refDisplay"
  | "refFilters"
  | "testId"
> & {
  /** The record: its definition's id or its channels' base (`party.account`). */
  record: string;
  /** The row to change; none: a new record. */
  row?: (Readonly<Record<string, unknown>> & { readonly id: string }) | null;
  /** Default "Kaydet". */
  submitLabel?: string;
  onClose: () => void;
  onSaved: (row: RecordRow, isNew: boolean) => void;
};

/**
 * A record's form in a dialog over the engine's definitions (7.2): `RecordFormDialog` (480 up to
 * four fields, 640 above) with the record's words, its channels and the choices of its references,
 * each named by its own record's title, never by its id.
 */
const ProgramRecordDialog = ({
  record,
  row = null,
  submitLabel = "Kaydet",
  testId = `record-dialog-${record}`,
  refFilters,
  ...form
}: ProgramRecordDialogProps): ReactElement => {
  const parts = useRecordParts(record, refFilters);
  return (
    <RecordFormDialog
      isOpen
      {...parts}
      {...form}
      row={row as RecordRow | null}
      submitLabel={submitLabel}
      testId={testId}
    />
  );
};

export type { ProgramRecordDialogProps };
export { ProgramRecordDialog };
