import {
  createRecordClient,
  recordTerms,
  RecordFormDialog,
  rowOf,
} from "@handijitcom/app-kit/records";
import type {
  AnyRecordDefinition,
  RecordFormDialogProps,
  RecordRow,
} from "@handijitcom/app-kit/records";
import { useMemo } from "react";
import type { ReactElement } from "react";

import { useEngine } from "./engine-provider";

/** How many choices of a reference a search lists. */
const OPTIONS = 20;
/** The name of a reference whose record cannot be read (deleted for good). */
const UNREAD = "Adı okunamadı";

type ProgramRecordDialogProps = Pick<
  RecordFormDialogProps,
  | "fields"
  | "omitted"
  | "initial"
  | "title"
  | "description"
  | "footerNote"
  | "size"
  | "spans"
  | "renderField"
  | "refDisplay"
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

type Named = Readonly<Record<string, unknown>> & { readonly id: string };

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
  ...form
}: ProgramRecordDialogProps): ReactElement => {
  const { client, recordOf, terms } = useEngine();
  const parts = useMemo(() => {
    const known = (name: string): AnyRecordDefinition => {
      const definition = recordOf(name);
      if (definition === undefined)
        throw new Error(
          `ProgramRecordDialog: "${name}" is not one of the engine's records`
        );
      return definition;
    };
    const definition = known(record);
    return {
      definition,
      terms: recordTerms(definition, terms),
      client: createRecordClient(definition, client.answer),
      options: async (target: string, search: string) => {
        const named = known(target);
        const page = (await createRecordClient(named, client.answer).list({
          search,
          limit: OPTIONS,
        })) as { rows?: readonly Named[] };
        return (page.rows ?? []).map((each) => ({
          value: each.id,
          label: String(each[named.title] ?? ""),
        }));
      },
      refLabels: async (target: string, ids: readonly string[]) => {
        const named = known(target);
        const reader = createRecordClient(named, client.answer);
        const pairs = await Promise.all(
          ids.map(async (id) => {
            const name = await reader
              .get(id)
              .then((answer) => rowOf(answer)[named.title])
              .catch(() => undefined);
            // One that cannot be read says so instead of loading for ever.
            return [id, typeof name === "string" ? name : UNREAD] as const;
          })
        );
        return new Map(pairs);
      },
    };
  }, [client, record, recordOf, terms]);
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
