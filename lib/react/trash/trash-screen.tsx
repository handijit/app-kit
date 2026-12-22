import { createFormat, messageOf } from "@handijitcom/app-kit";
import { Alert, Select, UISize, UIVariant } from "@handijitcom/ui";
import { useMemo, useState } from "react";
import type { ReactElement } from "react";

import { Page } from "../page/page";
import { useAppKit } from "../provider/app-kit-provider";
import { WriteButton } from "../read-only/write-button";
import { VirtualTable } from "../table/virtual-table";
import type { Column, RowKey } from "../table/virtual-table";

/** A soft-deleted record (a store's `list({ deleted: "only" })`, data contract §9.1). */
type TrashItem = {
  /** The record's id. */
  id: string;
  /** Its `version`: `restore(id, version)` takes it under the optimistic lock. */
  version: number;
  /** What it is ("Cari", "Ürün", "Taslak fatura"). */
  kind: string;
  /** What the user calls it ("Ayşe Yılmaz", "SF-2026-0042"). */
  label: string;
  /** `deleted_at`, the data contract's instant text. */
  deletedAt: string;
  /** Who deleted it, when the journal knows. */
  deletedBy?: string;
};

type TrashScreenProps = {
  items: readonly TrashItem[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /**
   * Brings the records back (each through its store's `restore(id, version)`). A rejection's
   * sentence is shown (`messageOf`): a business key another live record took, a version conflict.
   */
  onRestore: (items: readonly TrashItem[]) => Promise<void>;
  /** The page title; default "Çöp kutusu". */
  title?: string;
};

const ALL = "__all__";

/**
 * The Trash (data contract §9.1): every soft-deleted record a program's stores hold, newest
 * first, filtered by kind, restored one by one or together. Restoring is a write: greyed in the
 * read-only mode (`WriteButton`).
 */
const TrashScreen = ({
  items,
  isLoading = false,
  error = null,
  onRetry,
  onRestore,
  title,
}: TrashScreenProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.trash;
  const format = useMemo(() => createFormat({ locale }), [locale]);
  const [kind, setKind] = useState(ALL);
  const [selection, setSelection] = useState<ReadonlySet<RowKey>>(new Set());
  const [result, setResult] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const [isRestoring, setRestoring] = useState(false);
  const kinds = useMemo(
    () =>
      [...new Set(items.map((item) => item.kind))].sort((a, b) =>
        a.localeCompare(b, locale)
      ),
    [items, locale]
  );
  const rows = useMemo(
    () =>
      items
        .filter((item) => kind === ALL || item.kind === kind)
        .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)),
    [items, kind]
  );
  const chosen = rows.filter((row) => selection.has(row.id));
  const hasDeletedBy = items.some((item) => item.deletedBy !== undefined);
  const columns: Column<TrashItem>[] = [
    {
      key: "label",
      label: words.record,
      width: "minmax(180px, 2fr)",
      render: (row) => row.label,
    },
    {
      key: "kind",
      label: words.kind,
      width: "minmax(100px, 1fr)",
      render: (row) => row.kind,
    },
    {
      key: "deletedAt",
      label: words.deletedAt,
      width: "150px",
      render: (row) => format.formatDateTime(row.deletedAt),
    },
    ...(hasDeletedBy
      ? [
          {
            key: "deletedBy",
            label: words.deletedBy,
            width: "minmax(100px, 1fr)",
            drop: 1,
            render: (row: TrashItem) => row.deletedBy ?? "",
          },
        ]
      : []),
  ];

  const restore = async (targets: readonly TrashItem[]): Promise<void> => {
    setRestoring(true);
    setResult(null);
    try {
      await onRestore(targets);
      setSelection(new Set());
      setResult({
        tone: "success",
        text: words.restored(targets.length.toLocaleString(locale)),
      });
    } catch (cause) {
      setResult({ tone: "danger", text: messageOf(cause) });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Page
      title={title ?? words.title}
      subtitle={words.description}
      toolbar={
        kinds.length > 1 ? (
          <Select<string>
            label={words.kind}
            size="sm"
            value={kind}
            onChange={setKind}
            options={[
              { value: ALL, label: words.all },
              ...kinds.map((value) => ({ value, label: value })),
            ]}
          />
        ) : undefined
      }
      actions={
        <WriteButton
          type="button"
          variant={UIVariant.PRIMARY}
          size={UISize.SMALL}
          disabled={chosen.length === 0 || isRestoring}
          onClick={() => void restore(chosen)}
        >
          {chosen.length === 0
            ? words.restore
            : words.restoreSelected(chosen.length.toLocaleString(locale))}
        </WriteButton>
      }
    >
      {result !== null && (
        <Alert tone={result.tone}>
          <span role={result.tone === "danger" ? undefined : "status"}>
            {result.text}
          </span>
        </Alert>
      )}
      <VirtualTable<TrashItem>
        label={words.title}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        empty={{ title: words.empty, description: words.emptyDescription }}
        selection={selection}
        onSelectionChange={setSelection}
      />
    </Page>
  );
};

export type { TrashItem, TrashScreenProps };
export { TrashScreen };
