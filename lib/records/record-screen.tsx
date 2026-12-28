import { failureText, formatShortcut } from "@handijitcom/app-kit";
import {
  currentPlatform,
  ListDetail,
  useAppKit,
  useReadOnly,
  useShortcuts,
  WriteButton,
  ContentCard,
} from "@handijitcom/app-kit/react";
import type { Column, RowKey } from "@handijitcom/app-kit/react";
import {
  Button,
  EmptyState,
  Input,
  Menu,
  SegmentedControl,
  Tabs,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useMemo, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { Search } from "react-bootstrap-icons";

import { ChildRecords } from "./children/child-records";
import type { ChildRecord } from "./children/child-records";
import { createRecordClient, RecordRefusal, rowOf } from "./client";
import type {
  RecordFiles,
  RecordInvoke,
  RecordRow,
  RefOptions,
} from "./client";
import type {
  FieldDef,
  ListColumn,
  RecordBulkReport,
  RecordClient,
  AnyRecordDefinition,
  RecordPrintRequest,
} from "./definition";
import type { DraftStore } from "./drafts/draft-store";
import type { RefFilters } from "./fields/ref-filters";
import type { FieldRenderer } from "./fields/record-field";
import { isFinal } from "./final";
import { displayValue, inRecordCurrency } from "./fields/values";
import { RecordForm } from "./form/record-form";
import { ImportWizard } from "./import/import-wizard";
import { BulkBar } from "./list/bulk-bar";
import { RecordFilters } from "./list/record-filters";
import { useRecordList } from "./list/use-record-list";
import type { DeletedView } from "./list/use-record-list";
import { shownRefs, useRefLabels } from "./list/use-ref-labels";
import type { RefLabels } from "./list/use-ref-labels";
import { recordTerms } from "./terms";
import type { TermLookup } from "./terms";
import { useRecordTexts } from "./texts";
import { titleOf } from "./title";

/** A tab of the detail beside the record's fields: its child records, its history. */
type DetailTab = {
  id: string;
  label: string;
  render: (row: RecordRow) => ReactNode;
};

/** What a record hands out at a press: paper, or a file. */
type Giving = "print" | "export";

type RecordScreenProps = {
  /** The record, as the engine defined it (`defineRecord`). */
  definition: AnyRecordDefinition;
  /**
   * Calls a channel in main (the program's bridge, `window.desktop.invoke`): the screen makes
   * its client over the definition's channels (`createRecordClient`). Give this or `client`.
   */
  invoke?: RecordInvoke;
  /** The record channels through a client of the program's own; it wins over `invoke`. */
  client?: RecordClient;
  /** Main's file dialogs and printer: import, export and print are offered with them. */
  files?: RecordFiles;
  /** The choices of the `ref` fields and filters. */
  options?: RefOptions;
  /** 8.21: which records the references offer, by field key (`{ owner: { active: true } }`). */
  refFilters?: RefFilters;
  /** The names of the records the `ref` fields point at, for rows that do not carry them. */
  refLabels?: RefLabels;
  /** Tells the list that rows changed elsewhere (another window, a sync); returns the unsubscribe. */
  subscribe?: (listener: () => void) => () => void;
  /**
   * A new value reads the list and the open record again, keeping the selection and the detail's
   * tab: the program's own action changed rows (a goods receipt, a payment). Never remount the
   * screen (a `key`) for that: its tab, scroll and selection would start over.
   */
  revision?: number;
  /** The sector's terms (`useTerm`); a key without a term is shown as written. */
  term?: TermLookup;
  /** Tabs after the fields and the child records in the detail (a customer's history). */
  detailTabs?: readonly DetailTab[];
  /**
   * The child records of the definition's `children`, by record id: each listed in a tab of the
   * detail through its `ref` filter on `via`. A child left out has no tab.
   */
  childRecords?: Readonly<Record<string, ChildRecord>>;
  /** A child row was opened (Enter, a click): the program opens its record. */
  onOpenChild?: (record: string, row: RecordRow) => void;
  /** "Ekle" in a child tab: the program opens a new child of `parent`; without it no button. */
  onCreateChild?: (record: string, parent: RecordRow) => void;
  /**
   * Whether the user holds a permission key (`@handijitcom/access`): the definition's
   * `permissions.read` opens the screen, `write` new, save, import and bulk change, `remove`
   * delete and bring back. Default: every permission.
   */
  can?: (permission: string) => boolean;
  /** The screen's own buttons, before the record ones. */
  actions?: ReactNode;
  /**
   * Whether the screen starts a new record ("Yeni", ⌘N). False for a record the program opens
   * itself (a part's wait, opened by its line): its rows are still edited. Default true.
   */
  canCreate?: boolean;
  /** The program's own editors of some fields. */
  renderField?: Readonly<Record<string, FieldRenderer>>;
  /** Rows per page. Default 100. */
  pageSize?: number;
  /** Where the forms' drafts are kept; default the window's `localStorage`. */
  draftStore?: DraftStore;
  testId?: string;
};

/** How long the notice with "Geri al" stays after a delete (ms). */
const UNDO_MS = 15_000;

/** A bulk action's report, or its refusal thrown. */
const reportOf = (
  answer:
    | RecordBulkReport
    | {
        ok: false;
        code: string;
        message: string;
        fields: readonly { field: string; message: string }[];
      }
): RecordBulkReport => {
  if (answer.ok) return answer;
  throw new RecordRefusal(answer);
};

/**
 * When a list column gives way to the others (`VirtualTable`'s `drop`, 1 first). With the
 * definition's `priority` on any column, the highest priority goes first and a column without
 * one stays; without any, the first column (the record's name) stays and the last goes first.
 */
const dropRank = (
  columns: readonly ListColumn[],
  index: number
): number | undefined => {
  const top = Math.max(0, ...columns.map((column) => column.priority ?? 0));
  if (top === 0) return index === 0 ? undefined : columns.length - index;
  const { priority } = columns[index] as ListColumn;
  return priority === undefined ? undefined : top - priority + 1;
};

/**
 * A record's whole screen from its definition (the cycle PLAN §8.1 asks of every main record):
 * the list with search, filters, sort and multi-select; the detail and its form; new (⌘N), save
 * (⌘S), save and new (⌘⇧S); delete without a question (Delete) and "Geri al" in its notice; the
 * Trash; bulk change, print and delete; print (⌘P), export (⌘⇧E) and import (⌘O). Every word
 * takes the sector's terms; the empty list says how to begin. A final document is read-only and
 * never deleted; the child records are tabs of the detail; an action the user's permissions do
 * not allow is not offered, and without the read permission the screen says so and asks nothing.
 */
const RecordScreen = (props: RecordScreenProps): ReactElement => {
  const texts = useRecordTexts();
  const { definition, can = allowAll, testId } = props;
  if (props.client === undefined && props.invoke === undefined)
    throw new TypeError(
      "RecordScreen: give it main's invoke (or a client) to reach the record's channels"
    );
  if (definition.permissions !== undefined && !can(definition.permissions.read))
    return (
      <div className="hd-record-screen" data-testid={testId}>
        <ContentCard>
          <EmptyState
            // The screen's only heading: the list, which names it otherwise, is not drawn.
            headingLevel={2}
            title={texts.list.noAccess}
            description={texts.list.noAccessDescription}
          />
        </ContentCard>
      </div>
    );
  return <RecordScreenContent {...props} />;
};

const allowAll = (): boolean => true;

const RecordScreenContent = ({
  definition,
  client: given,
  invoke,
  files = {},
  options,
  refFilters,
  refLabels,
  subscribe,
  revision,
  term,
  detailTabs = [],
  childRecords = {},
  onOpenChild,
  onCreateChild,
  can = allowAll,
  actions,
  canCreate: isCreatable = true,
  renderField,
  pageSize,
  draftStore,
  testId,
}: RecordScreenProps): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.list;
  const client = useMemo(
    () => given ?? createRecordClient(definition, invoke as RecordInvoke),
    [given, invoke, definition]
  );
  const { locale } = useAppKit();
  const isReadOnly = useReadOnly() !== null;
  const { permissions } = definition;
  const canWrite = permissions === undefined || can(permissions.write);
  const canStart = canWrite && isCreatable;
  const canRemove =
    permissions === undefined || can(permissions.remove ?? permissions.write);
  const terms = useMemo(
    () => recordTerms(definition, term),
    [definition, term]
  );
  const platform = currentPlatform();
  const count = (value: number): string => value.toLocaleString(locale);
  const list = useRecordList({
    client,
    subscribe,
    revision,
    pageSize: pageSize ?? definition.list.pageSize,
    initial: {
      search: "",
      filters: {},
      sort: {
        field: definition.list.defaultSort.field as string,
        direction: definition.list.defaultSort.direction,
      },
      deleted: "exclude",
    },
  });
  const refDisplay = useRefLabels(definition, list.rows, refLabels);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** A new record's form is open: its number keys the form, so "save and new" opens a fresh one. */
  const [creating, setCreating] = useState(0);
  const [selection, setSelection] = useState<ReadonlySet<RowKey>>(new Set());
  const [isImporting, setImporting] = useState(false);
  const [tab, setTab] = useState("fields");
  const [giving, setGiving] = useState<ReadonlySet<Giving>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const isTrash = list.query.deleted === "only";
  const selected = list.rows.find((row) => row.id === selectedId) ?? null;
  const selectedRows = list.rows.filter((row) => selection.has(row.id));
  const { pickImport, saveExport, print: printModel } = files;
  const canImport =
    definition.import !== false && pickImport !== undefined && canWrite;
  const canExport = definition.export !== false && saveExport !== undefined;
  const print = definition.print === false ? undefined : definition.print;
  const canPrint = print !== undefined && printModel !== undefined;

  const columns = useMemo<Column<RecordRow>[]>(
    () =>
      definition.list.columns.map((column, index, all) => {
        const key = column.field as string;
        // defineRecord has checked that every column names a field.
        const field = definition.fields[key] as FieldDef;
        const align =
          column.align ??
          (field.kind === "number" || field.kind === "integer"
            ? "end"
            : "start");
        return {
          key,
          label: terms.label(field.label),
          width:
            column.width === undefined
              ? // As wide as its header and cells need (the table measures them), sharing the rest.
                "minmax(4rem, 1fr)"
              : `${String(column.width)}px`,
          align,
          // engine-kit orders a list by no reference and no `rows` field.
          sortKey:
            column.sortable === false ||
            field.kind === "ref" ||
            field.kind === "ref-list" ||
            field.kind === "rows"
              ? undefined
              : key,
          drop: dropRank(all, index),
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
    [definition, terms, texts.values, refDisplay]
  );

  // Offered only while writing is allowed (its buttons and shortcut are off otherwise).
  const startNew = (): void => {
    setImporting(false);
    if (isTrash) list.setDeleted("exclude");
    setSelectedId(null);
    setCreating((value) => value + 1);
  };

  const setView = (view: DeletedView): void => {
    list.setDeleted(view);
    setSelection(new Set());
    setSelectedId(null);
    setCreating(0);
  };

  const restoreRows = (rows: readonly RecordRow[]): Promise<void> =>
    Promise.all(
      rows.map((row) =>
        client.restore({ id: row.id, version: row.version }).then(rowOf)
      )
    )
      .then((back) => back.length)
      .then((restored) => {
        toast.success(
          rows.length === 1
            ? texts.remove.restored(
                titleOf(definition, rows[0] as RecordRow, refDisplay)
              )
            : texts.remove.restoredMany(count(restored))
        );
        list.reload();
      })
      .catch((cause: unknown) => {
        toast.error(failureText(texts.remove.restoreFailed, cause));
        list.reload();
      });

  /** Deletes at once: the rows leave the list, the notice offers "Geri al"; no question first. */
  const removeRows = (targetRows: readonly RecordRow[]): void => {
    if (isReadOnly || isTrash || targetRows.length === 0) return;
    // Main refuses to delete a final document: it stays, and the notice says why.
    const rows = targetRows.filter((row) => !isFinal(definition, row));
    if (rows.length < targetRows.length)
      toast.error(texts.remove.final(count(targetRows.length - rows.length)));
    if (rows.length === 0) return;
    const ids = rows.map((row) => row.id);
    const putBack = list.hide(ids);
    if (selectedId !== null && ids.includes(selectedId)) {
      // The cursor moves on to the next row that stays, or the one before.
      const index = list.rows.findIndex((row) => row.id === selectedId);
      const stays = (row: RecordRow): boolean => !ids.includes(row.id);
      const after =
        list.rows.slice(index + 1).find(stays) ??
        list.rows.slice(0, index).reverse().find(stays);
      setSelectedId(after?.id ?? null);
    }
    setSelection(new Set());
    // engine-kit has the bulk-remove channel only for `bulk.remove: true`.
    const removed: Promise<readonly RecordRow[]> =
      rows.length > 1 && definition.bulk?.remove === true
        ? client
            .bulkRemove({
              items: rows.map(({ id, version }) => ({ id, version })),
            })
            .then(reportOf)
            .then((report) => {
              const left = new Set(report.skipped.map((item) => item.id));
              // A soft delete is the row's next version (data contract §2.4).
              return rows
                .filter((row) => !left.has(row.id))
                .map((row) => ({ ...row, version: row.version + 1 }));
            })
        : Promise.all(
            rows.map((row) =>
              client.remove({ id: row.id, version: row.version }).then(rowOf)
            )
          );
    removed
      .then((gone) => {
        if (gone.length < rows.length) list.reload();
        if (gone.length === 0) return;
        toast.success(
          gone.length === 1
            ? texts.remove.done(
                terms.one,
                titleOf(definition, gone[0] as RecordRow, refDisplay)
              )
            : texts.remove.doneMany(count(gone.length)),
          {
            duration: UNDO_MS,
            action: {
              label: texts.remove.undo,
              onClick: () => void restoreRows(gone),
            },
          }
        );
      })
      .catch((cause: unknown) => {
        putBack();
        toast.error(failureText(texts.remove.failed, cause));
      });
  };

  const targets = (): readonly RecordRow[] =>
    selectedRows.length > 0
      ? selectedRows
      : selected === null
        ? []
        : [selected];

  // Offered only with main's printer, and a record's print only with a record to print.
  /** Printing or exporting: its button is at work until the answer and takes no second press. */
  const give = (kind: Giving, work: () => Promise<unknown>): void => {
    if (giving.has(kind)) return;
    setGiving((current) => new Set(current).add(kind));
    void work()
      .catch((cause: unknown) => {
        const { failed } = kind === "print" ? texts.print : texts.exporting;
        toast.error(failureText(failed, cause));
      })
      .finally(() =>
        setGiving(
          (current) => new Set([...current].filter((each) => each !== kind))
        )
      );
  };

  const runPrint = (kind: "list" | "detail" | "label"): void => {
    const output = printModel as NonNullable<RecordFiles["print"]>;
    const ids = targets().map((row) => row.id);
    let requests: RecordPrintRequest[];
    if (kind === "list") requests = [{ kind, query: list.sent }];
    else if (kind === "label") requests = [{ kind, ids }];
    else requests = ids.map((id) => ({ kind, id }));
    // One after another: the printer takes each record's page in the list's order.
    give("print", async () => {
      for (const request of requests) {
        const model = await client.print(request);
        if ("ok" in model) throw new RecordRefusal(model);
        await output(model as Parameters<typeof output>[0]);
      }
    });
  };

  // Offered only with main's save dialog.
  const runExport = (format: "xlsx" | "csv"): void => {
    const save = saveExport as NonNullable<RecordFiles["saveExport"]>;
    give("export", async () => {
      const table = await client.export(list.sent);
      const written = await save(table, format);
      if (written !== null)
        toast.success(
          texts.exporting.done(count(table.rows.length), written.fileName)
        );
    });
  };

  const updateRows = async (field: string, value: unknown): Promise<void> => {
    try {
      const report = reportOf(
        await client.bulkUpdate({
          items: selectedRows.map(({ id, version }) => ({ id, version })),
          patch: { [field]: value } as never,
        })
      );
      list.reload();
      toast.success(texts.bulk.updated(count(report.changed)), {
        description:
          report.skipped.length === 0
            ? undefined
            : texts.bulk.skipped(count(report.skipped.length)),
      });
    } catch (cause: unknown) {
      toast.error(failureText(texts.bulk.failed, cause));
      throw cause;
    }
  };

  const onKeyDown = useShortcuts([
    {
      shortcut: "Mod+N",
      run: startNew,
      isEnabled: canStart && !isReadOnly && !isImporting,
    },
    {
      shortcut: "Mod+F",
      run: () => {
        searchRef.current?.focus();
        searchRef.current?.select();
      },
      isEnabled: !isImporting,
    },
    {
      shortcut: "Delete",
      run: () => removeRows(targets()),
      isEnabled: canRemove && !isTrash && !isImporting,
    },
    {
      shortcut: "Mod+Backspace",
      run: () => removeRows(targets()),
      isEnabled: canRemove && !isTrash && !isImporting,
    },
    {
      shortcut: "Mod+P",
      run: () => {
        if (targets().length > 0 && print?.detail !== undefined)
          runPrint("detail");
        // engine-kit prints the list only for `print.list: true`.
        else if (print?.list === true) runPrint("list");
      },
      isEnabled: canPrint && !isImporting,
    },
    {
      shortcut: "Mod+Shift+E",
      run: () => runExport("xlsx"),
      isEnabled: canExport && !isImporting,
    },
    {
      shortcut: "Mod+O",
      run: () => setImporting(true),
      isEnabled: canImport && !isReadOnly && !isImporting,
    },
  ]);

  if (isImporting && canImport)
    return (
      <div className="hd-record-screen" data-testid={testId}>
        <ImportWizard
          definition={definition}
          terms={terms}
          client={client}
          pickImport={pickImport as NonNullable<RecordFiles["pickImport"]>}
          onDone={(outcome) => {
            // An earlier import taken back does not close the one under way.
            if (outcome === "imported") setImporting(false);
            list.reload();
          }}
          onCancel={() => setImporting(false)}
        />
      </div>
    );

  const hasQuery =
    list.query.search.trim() !== "" ||
    Object.keys(list.query.filters).length > 0;
  const newShortcut = formatShortcut("Mod+N", platform);
  let empty: { title: string; description?: string; action?: ReactNode };
  if (isTrash)
    empty = {
      title: words.trashEmpty,
      description: words.trashEmptyDescription,
    };
  else if (hasQuery)
    empty = {
      title: words.noMatch,
      description: words.noMatchDescription,
      action: (
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          onClick={list.clearFilters}
        >
          {words.clearFilters}
        </Button>
      ),
    };
  else
    empty = {
      title: isCreatable ? words.emptyTitle(terms.acc) : words.emptyNone,
      description: canStart ? words.emptyDescription(newShortcut) : undefined,
      action: (
        <span className="hd-record-screen__empty-actions">
          {canStart && (
            <WriteButton
              type="button"
              variant={UIVariant.PRIMARY}
              size={UISize.SMALL}
              onClick={startNew}
            >
              {words.emptyAction(terms.oneLower)}
            </WriteButton>
          )}
          {canImport && (
            <WriteButton
              type="button"
              variant={UIVariant.SECONDARY}
              size={UISize.SMALL}
              onClick={() => setImporting(true)}
            >
              {texts.importing.action}
            </WriteButton>
          )}
        </span>
      ),
    };

  // A child the program gave and the user may read; "Ekle" with its write permission.
  const childTabs = (definition.children ?? []).flatMap((entry) => {
    const child = childRecords[entry.record];
    const rights = child?.definition.permissions;
    if (child === undefined || (rights !== undefined && !can(rights.read)))
      return [];
    return [
      {
        record: entry.record,
        via: entry.via,
        label: terms.label(entry.label),
        child,
        canCreate: rights === undefined || can(rights.write),
      },
    ];
  });

  const printItems = [
    ...(print?.list === true
      ? [
          {
            id: "list",
            label: texts.print.list,
            onSelect: () => runPrint("list"),
          },
        ]
      : []),
    ...(print?.detail === undefined
      ? []
      : [
          {
            id: "detail",
            label:
              selectedRows.length > 1
                ? texts.print.selected(count(selectedRows.length))
                : texts.print.detail,
            onSelect: () => runPrint("detail"),
            isDisabled: targets().length === 0,
          },
        ]),
    ...(print?.label === undefined
      ? []
      : [
          {
            id: "label",
            label: texts.print.label,
            onSelect: () => runPrint("label"),
            isDisabled: targets().length === 0,
          },
        ]),
  ];

  const hasForm =
    canWrite &&
    (creating > 0 ||
      (selectedId !== null && list.rows.some(({ id }) => id === selectedId)));
  const form = (row: RecordRow | null): ReactElement => (
    <RecordForm
      key={row === null ? `new:${String(creating)}` : row.id}
      definition={definition}
      terms={terms}
      client={client}
      options={options}
      refFilters={refFilters}
      refDisplay={refDisplay}
      {...(refLabels === undefined ? {} : { refLabels })}
      row={row}
      renderField={renderField}
      isReadOnly={isReadOnly}
      canWrite={canWrite}
      canRestore={canRemove}
      draftStore={draftStore}
      onSaved={({ row: saved, isNew, andNew }) => {
        list.put(saved, isNew);
        if (andNew) {
          setSelectedId(null);
          setCreating((value) => value + 1);
        } else {
          setCreating(0);
          setSelectedId(saved.id);
        }
      }}
      onRestored={() => {
        setSelectedId(null);
        list.reload();
      }}
    />
  );

  return (
    <div
      className="hd-record-screen"
      data-testid={testId}
      onKeyDown={onKeyDown}
    >
      <ListDetail<RecordRow>
        // A view of its own: the cursor starts again on the first row, and the detail follows it.
        key={list.query.deleted}
        title={terms.many}
        toolbar={
          <div className="hd-record-screen__toolbar">
            <span className="hd-record-screen__search">
              <Input
                ref={searchRef}
                size="sm"
                type="search"
                aria-label={words.searchLabel}
                placeholder={words.searchPlaceholder(
                  formatShortcut("Mod+F", platform)
                )}
                prefix={<Search aria-hidden="true" />}
                value={list.query.search}
                onChange={(event) => list.setSearch(event.target.value)}
                onKeyDown={(event) => {
                  // ↓ from the search goes to the list, as a command palette does.
                  if (event.key !== "ArrowDown") return;
                  event.preventDefault();
                  event.currentTarget
                    .closest(".hd-record-screen")
                    ?.querySelector<HTMLElement>('[role="grid"]')
                    ?.focus();
                }}
              />
            </span>
            {(definition.list.filters?.length ?? 0) > 0 && (
              <RecordFilters
                definition={definition}
                terms={terms}
                values={list.query.filters}
                onChange={list.setFilter}
                options={options}
              />
            )}
            <SegmentedControl<DeletedView>
              size="sm"
              label={words.view}
              options={[
                { value: "exclude", label: words.live },
                { value: "only", label: words.trash },
              ]}
              value={list.query.deleted}
              onChange={setView}
            />
            {selection.size > 0 && (
              <BulkBar
                definition={definition}
                terms={terms}
                count={selection.size}
                isTrash={isTrash}
                isReadOnly={isReadOnly}
                options={options}
                refFilters={refFilters}
                fields={canWrite ? (definition.bulk?.update ?? []) : []}
                onUpdate={updateRows}
                isPrinting={giving.has("print")}
                onPrint={
                  canPrint && print?.detail !== undefined
                    ? () => runPrint("detail")
                    : undefined
                }
                onRemove={
                  definition.bulk?.remove === false || !canRemove
                    ? undefined
                    : () => removeRows(selectedRows)
                }
                onRestore={
                  canRemove ? () => restoreRows(selectedRows) : undefined
                }
                onClear={() => setSelection(new Set())}
              />
            )}
          </div>
        }
        actions={
          <>
            {actions}
            {canPrint && printItems.length > 0 && (
              <Menu
                label={texts.print.menu}
                trigger={
                  <Button
                    type="button"
                    variant={UIVariant.SECONDARY}
                    size={UISize.SMALL}
                    isLoading={giving.has("print")}
                  >
                    {texts.print.menu}
                  </Button>
                }
                items={printItems}
              />
            )}
            {canExport && (
              <Menu
                label={texts.exporting.menu}
                trigger={
                  <Button
                    type="button"
                    variant={UIVariant.SECONDARY}
                    size={UISize.SMALL}
                    isLoading={giving.has("export")}
                  >
                    {texts.exporting.menu}
                  </Button>
                }
                items={[
                  {
                    id: "xlsx",
                    label: texts.exporting.xlsx,
                    onSelect: () => runExport("xlsx"),
                  },
                  {
                    id: "csv",
                    label: texts.exporting.csv,
                    onSelect: () => runExport("csv"),
                  },
                ]}
              />
            )}
            {canImport && (
              <WriteButton
                type="button"
                variant={UIVariant.SECONDARY}
                size={UISize.SMALL}
                onClick={() => setImporting(true)}
              >
                {texts.importing.action}
              </WriteButton>
            )}
            {!isTrash && canStart && (
              <WriteButton
                type="button"
                isNew
                // One primary on a screen (TASARIM §6): with a form beside the list it is Kaydet.
                variant={hasForm ? UIVariant.SECONDARY : UIVariant.PRIMARY}
                size={UISize.SMALL}
                onClick={startNew}
              >
                {words.create(terms.oneLower)}
              </WriteButton>
            )}
          </>
        }
        label={terms.many}
        columns={columns}
        rows={list.rows}
        rowKey={(row) => row.id}
        total={list.total}
        isTotalCapped={list.isTotalCapped}
        hasMore={list.hasMore}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={list.reload}
        onEndReached={list.loadMore}
        empty={empty}
        sort={{
          key: list.query.sort.field,
          direction: list.query.sort.direction,
        }}
        onSort={(sort) =>
          list.setSort({ field: sort.key, direction: sort.direction })
        }
        selection={selection}
        onSelectionChange={setSelection}
        rowTone={isTrash ? () => "muted" : undefined}
        selectedKey={creating > 0 ? null : selectedId}
        followCursor={creating === 0}
        onSelect={(row) => {
          setCreating(0);
          setSelectedId(row.id);
        }}
        pending={
          creating > 0
            ? {
                title: texts.form.newTitle(terms.oneLower),
                content: form(null),
              }
            : null
        }
        detailTitle={(row) => titleOf(definition, row, refDisplay) || terms.one}
        renderDetail={(row) =>
          detailTabs.length === 0 && childTabs.length === 0 ? (
            form(row)
          ) : (
            <Tabs
              ariaLabel={titleOf(definition, row, refDisplay) || terms.one}
              activeId={tab}
              onChange={setTab}
              items={[
                { id: "fields", label: texts.form.details, content: form(row) },
                ...childTabs.map(
                  ({ record, via, label, child, canCreate }) => ({
                    id: `child:${record}`,
                    label,
                    content: (
                      <ChildRecords
                        key={row.id}
                        parent={row}
                        via={via}
                        child={child}
                        terms={recordTerms(child.definition, term)}
                        label={label}
                        refLabels={refLabels}
                        onOpen={
                          onOpenChild === undefined
                            ? undefined
                            : (childRow) => onOpenChild(record, childRow)
                        }
                        onCreate={
                          onCreateChild === undefined || !canCreate
                            ? undefined
                            : () => onCreateChild(record, row)
                        }
                      />
                    ),
                  })
                ),
                ...detailTabs.map((item) => ({
                  id: item.id,
                  label: item.label,
                  content: item.render(row),
                })),
              ]}
            />
          )
        }
        testId={testId === undefined ? undefined : `${testId}-table`}
      />
    </div>
  );
};

export type { DetailTab, RecordScreenProps };
export { RecordScreen };
