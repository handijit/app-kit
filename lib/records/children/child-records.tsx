import { VirtualTable, WriteButton } from "@handijitcom/app-kit/react";
import type { Column } from "@handijitcom/app-kit/react";
import { Alert, UISize, UIVariant } from "@handijitcom/ui";
import { useMemo } from "react";
import type { ReactElement } from "react";

import type { RecordRow } from "../client";
import type {
  AnyRecordDefinition,
  FieldDef,
  RecordClient,
} from "../definition";
import { displayValue, inRecordCurrency } from "../fields/values";
import { useRecordList } from "../list/use-record-list";
import { shownRefs, useRefLabels } from "../list/use-ref-labels";
import type { RefLabels } from "../list/use-ref-labels";
import type { RecordTerms } from "../terms";
import { useRecordTexts } from "../texts";

/** A child record the screen can list: its definition and its channels. */
type ChildRecord = {
  definition: AnyRecordDefinition;
  client: Pick<RecordClient, "list">;
};

type ChildRecordsProps = {
  /** The open record the rows belong to. */
  parent: RecordRow;
  /** The child's field that refers to the parent (the definition's `children[].via`). */
  via: string;
  child: ChildRecord;
  /** The child's names from its terms. */
  terms: RecordTerms;
  /** The tab's name ("Kalemler"). */
  label: string;
  refLabels?: RefLabels;
  /** Enter or a click on a child row: the program opens its record. */
  onOpen?: (row: RecordRow) => void;
  /** "Ekle": the program opens a new child of the parent; without it there is no button. */
  onCreate?: () => void;
};

/**
 * The rows of a child record that refer to the open record, as a tab of its detail: engine-kit's
 * `children` (`{ record, via, label }`). The list asks the child's `list` channel through the
 * child's `ref` filter on `via`, so the child's definition declares one; without it the tab says
 * so instead of listing every row.
 */
const ChildRecords = (props: ChildRecordsProps): ReactElement => {
  const texts = useRecordTexts();
  const filter = props.child.definition.list.filters?.find(
    (item) => item.field === props.via && item.kind === "ref"
  );
  if (filter === undefined)
    return <Alert tone="danger">{texts.children.unlisted}</Alert>;
  return <ChildList {...props} filterId={filter.id} />;
};

/** The child rows through the child's `ref` filter on the parent. */
const ChildList = ({
  parent,
  via,
  child,
  terms,
  label,
  refLabels,
  onOpen,
  onCreate,
  filterId,
}: ChildRecordsProps & { filterId: string }): ReactElement => {
  const texts = useRecordTexts();
  const { definition, client } = child;
  const list = useRecordList({
    client,
    pageSize: definition.list.pageSize,
    initial: {
      search: "",
      filters: { [filterId]: [parent.id] },
      sort: {
        field: definition.list.defaultSort.field as string,
        direction: definition.list.defaultSort.direction,
      },
      deleted: "exclude",
    },
  });
  const refDisplay = useRefLabels(definition, list.rows, refLabels);
  const columns = useMemo<Column<RecordRow>[]>(
    () =>
      definition.list.columns
        .filter((column) => column.field !== via)
        .map((column) => {
          const key = column.field as string;
          // defineRecord has checked that every column names a field.
          const field = definition.fields[key] as FieldDef;
          return {
            key,
            label: terms.label(field.label),
            width:
              column.width === undefined
                ? // As wide as its header and cells need (the table measures them), sharing the rest.
                  "minmax(4rem, 1fr)"
                : `${String(column.width)}px`,
            align:
              column.align ??
              (field.kind === "number" || field.kind === "integer"
                ? "end"
                : "start"),
            render: (row: RecordRow) =>
              displayValue(
                inRecordCurrency(definition, key, row),
                row[key],
                texts.values,
                terms.label,
                shownRefs(refDisplay, key, field, row)
              ),
          };
        }),
    [definition, via, terms, texts.values, refDisplay]
  );

  return (
    <div className="hd-record-children">
      {onCreate !== undefined && (
        <div className="hd-record-children__actions">
          <WriteButton
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={onCreate}
          >
            {texts.children.create}
          </WriteButton>
        </div>
      )}
      <VirtualTable<RecordRow>
        label={label}
        columns={columns}
        rows={list.rows}
        rowKey={(row) => row.id}
        total={list.total}
        isTotalCapped={list.isTotalCapped}
        hasMore={list.hasMore}
        onEndReached={list.loadMore}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={list.reload}
        empty={{ title: texts.children.empty(label) }}
        onOpen={onOpen}
      />
    </div>
  );
};

export type { ChildRecord, ChildRecordsProps };
export { ChildRecords };
