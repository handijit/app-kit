import { VirtualTable, useAppKit } from "@handijitcom/app-kit/react";
import type { RowKey } from "@handijitcom/app-kit/react";
import { Button, UISize, UIVariant } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import type { RecordImportChoice, RecordImportReport } from "../definition";
import { useRecordTexts } from "../texts";
import type { RecordTexts } from "../texts";

type ReportRow = RecordImportReport["rows"][number];
/** What the file's row does: nothing, a new record, or the record's change. */
type AlikeAction = RecordImportChoice["action"];

/** A row of the file that is like a record of the program or an earlier row of the file. */
type AlikeRow = {
  readonly row: number;
  /** `stored`: like a record; `repeat`: like an earlier row; `keyed`: its key is a record's. */
  readonly kind: "stored" | "repeat" | "keyed";
  /** The record "Güncelle" writes on; null when there is none, or more than one as likely. */
  readonly target: string | null;
  /** What happens to it until the user says otherwise. */
  readonly usual: AlikeAction;
  readonly source: ReportRow;
};

/** The table's height: its rows, up to eight, with its header, its count and its border. */
const ROW = 38;
const FRAME = 80;
const MAX_ROWS = 8;

/** The records a row is like, the one that shares the most fields first. */
const mostAlike = ({ candidates = [] }: ReportRow) =>
  [...candidates].sort((one, two) => two.fields.length - one.fields.length);

/** The one record a row is most like: no other shares as many fields. */
const targetOf = (row: ReportRow): string | null => {
  const [first, second] = mostAlike(row);
  return first === undefined || first.fields.length === second?.fields.length
    ? null
    : first.id;
};

/** The rows a dry run found alike, in the sheet's order. */
const alikeRows = (report: RecordImportReport): readonly AlikeRow[] =>
  report.rows.flatMap((source): AlikeRow[] => {
    const { row, action, candidates = [], repeats, isLikelySame } = source;
    const usual = isLikelySame === true ? "skip" : "new";
    if (candidates.length > 0)
      return [{ row, kind: "stored", target: targetOf(source), usual, source }];
    if (repeats !== undefined)
      return [{ row, kind: "repeat", target: null, usual, source }];
    if (action === "update")
      return [
        { row, kind: "keyed", target: source.id, usual: "update", source },
      ];
    return [];
  });

/** Whether a row can be given this action. */
const canTake = (row: AlikeRow, action: AlikeAction): boolean =>
  action === "skip" ||
  (action === "update" ? row.target !== null : row.kind !== "keyed");

/** The commit's choices: what differs from what an import does by itself. */
const choicesOf = (
  rows: readonly AlikeRow[],
  actions: ReadonlyMap<number, AlikeAction>
): readonly RecordImportChoice[] =>
  rows.flatMap(({ row, kind, target, usual }): RecordImportChoice[] => {
    const action = actions.get(row) ?? usual;
    if (action === "skip") return [{ row, action }];
    return action === "update" && kind === "stored"
      ? [{ row, action, id: target as string }]
      : [];
  });

/** What a row is like, in a sentence: "Ali Demir · aynı: Telefon, Ad". */
const likeText = (
  { kind, source }: AlikeRow,
  words: RecordTexts["importing"],
  labelOf: (field: string) => string
): string => {
  const { repeats, isUnchanged } = source;
  const candidates = mostAlike(source);
  /** Every value the same: the first few say it. */
  const same = (fields: readonly string[]): string =>
    fields.slice(0, 3).map(labelOf).join(", ");
  if (kind === "keyed")
    return isUnchanged === true ? words.unchanged : words.keyed;
  if (kind === "repeat") {
    const earlier = repeats as NonNullable<typeof repeats>;
    return words.like(words.fileRow(String(earlier.row)), same(earlier.fields));
  }
  // A row of this kind has at least one.
  const first = candidates[0] as (typeof candidates)[number];
  const text = words.like(first.title ?? words.someRecord, same(first.fields));
  return candidates.length < 2
    ? text
    : `${text} ${words.moreAlike(String(candidates.length - 1))}`;
};

/**
 * The preview's rows that are not simply new (8.6): what each is like and what happens to it. A
 * row that says what the program already has is left out unless the user asks for it; the user
 * marks rows and says so, one or all at once.
 */
const ImportAlike = ({
  rows,
  actions,
  labelOf,
  nameOf,
  onChange,
  isBusy,
}: {
  rows: readonly AlikeRow[];
  actions: ReadonlyMap<number, AlikeAction>;
  /** A field's label. */
  labelOf: (field: string) => string;
  /** What the file calls a row. */
  nameOf: (row: number) => string;
  onChange: (next: ReadonlyMap<number, AlikeAction>) => void;
  /** The counts are being read again. */
  isBusy: boolean;
}): ReactElement => {
  const words = useRecordTexts().importing;
  const { locale } = useAppKit();
  const count = (value: number): string => value.toLocaleString(locale);
  const [selection, setSelection] = useState<ReadonlySet<RowKey>>(new Set());
  const marked = rows.filter(({ row }) => selection.has(row));
  const countOf = (kind: AlikeRow["kind"]): number =>
    rows.filter((row) => row.kind === kind).length;
  const heads = [
    [countOf("stored"), words.stored],
    [countOf("repeat"), words.repeated],
    [countOf("keyed"), words.updated],
  ] as const;
  const give = (action: AlikeAction): void => {
    onChange(
      new Map([
        ...actions,
        ...marked
          .filter((row) => canTake(row, action))
          .map(({ row }) => [row, action] as const),
      ])
    );
    setSelection(new Set());
  };
  const actionOf = ({ row, usual }: AlikeRow): AlikeAction =>
    actions.get(row) ?? usual;
  return (
    <section className="hd-record-import__alike">
      <h3 className="hd-record-import__heading">
        {heads
          .filter(([found]) => found > 0)
          .map(([found, say]) => say(count(found)))
          .join(" · ")}
      </h3>
      <p className="hd-record-import__text">{words.alikeHint}</p>
      <div
        className="hd-record-bulk"
        role="toolbar"
        aria-label={words.alikeActions}
      >
        <span className="hd-record-bulk__count" aria-live="polite">
          {words.marked(count(marked.length))}
        </span>
        {(["skip", "new", "update"] as const).map((action) => (
          <Button
            key={action}
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            disabled={isBusy || !marked.some((row) => canTake(row, action))}
            onClick={() => give(action)}
          >
            {words.give[action]}
          </Button>
        ))}
      </div>
      <div
        className="hd-record-import__table"
        style={{ height: Math.min(rows.length, MAX_ROWS) * ROW + FRAME }}
      >
        <VirtualTable<AlikeRow>
          label={words.alike}
          rows={rows}
          total={rows.length}
          rowKey={({ row }) => row}
          selection={selection}
          onSelectionChange={setSelection}
          rowHeight={ROW}
          rowTone={(row) => (actionOf(row) === "skip" ? "muted" : null)}
          columns={[
            {
              key: "row",
              label: words.rowColumn,
              width: "72px",
              align: "end",
              render: ({ row }) => count(row),
            },
            {
              key: "name",
              label: words.inFile,
              width: "minmax(140px, 1fr)",
              render: ({ row }) => nameOf(row),
            },
            {
              key: "like",
              label: words.inProgram,
              width: "minmax(200px, 2fr)",
              render: (row) => likeText(row, words, labelOf),
            },
            {
              key: "action",
              label: words.outcome,
              width: "130px",
              render: (row) => words.will[actionOf(row)],
            },
          ]}
        />
      </div>
    </section>
  );
};

export type { AlikeAction, AlikeRow };
export { alikeRows, choicesOf, ImportAlike };
