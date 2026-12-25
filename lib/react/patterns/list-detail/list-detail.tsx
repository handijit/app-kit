import { UISize, UIVariant } from "@handijitcom/ui";
import { useRef } from "react";
import type { ReactElement, ReactNode } from "react";

import { useShortcuts } from "../../keymap/use-shortcuts";
import { Page } from "../../page/page";
import { TableCard } from "../../layout/content-card";
import { useAppKit } from "../../provider/app-kit-provider";
import { useReadOnly } from "../../read-only/read-only-provider";
import { WriteButton } from "../../read-only/write-button";
import { VirtualTable } from "../../table/virtual-table";
import type { RowKey, VirtualTableProps } from "../../table/virtual-table";

type ListDetailProps<Row> = Omit<
  VirtualTableProps<Row>,
  "onOpen" | "onActiveChange" | "label"
> & {
  /** The screen's title ("Öğrenciler"). */
  title: ReactNode;
  /** The list's accessible name; default the title when it is text. */
  label?: string;
  subtitle?: ReactNode;
  /** Filters and a view switch above the rows, in the list's card ("Öğrenciler | Eğitmenler"). */
  toolbar?: ReactNode;
  /** The screen's own buttons, before "Yeni". */
  actions?: ReactNode;
  /** The record in the detail pane; null for none. */
  selectedKey: RowKey | null;
  /** A row was opened (Enter, a double click) or the cursor moved with `followCursor`. */
  onSelect: (row: Row) => void;
  /** The detail pane of a record: its tabs, its fields, its own actions. */
  renderDetail: (row: Row) => ReactNode;
  /** The detail pane's heading; default "Ayrıntı". */
  detailTitle?: (row: Row) => ReactNode;
  /** "Yeni" (⌘N / Ctrl+N). */
  onCreate?: () => void;
  createLabel?: string;
  /** Whether the detail follows the list's cursor (arrows) or only an opened row. Default true. */
  followCursor?: boolean;
  /**
   * A record being written that is not in the list yet (a new one): drawn in the detail pane in
   * place of the selection, with its own heading.
   */
  pending?: { title: ReactNode; content: ReactNode } | null;
};

/**
 * The `liste-ayrinti` pattern: a list (`VirtualTable`, with its paging, sorting, selection and
 * four states; its toolbar in the same card, TASARIM §6) and the chosen record's detail beside it. ↑ ↓ move (the detail follows), Enter
 * goes into the detail, Escape in the detail comes back to the list, ⌘N starts a new record. A
 * list a person fills row by row is `EditableGrid` instead (Enter goes to the next row).
 */
const ListDetail = <Row,>({
  title,
  label,
  subtitle,
  toolbar,
  actions,
  selectedKey,
  onSelect,
  renderDetail,
  detailTitle,
  onCreate,
  createLabel,
  followCursor = true,
  pending = null,
  ...table
}: ListDetailProps<Row>): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.listDetail;
  const listRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const isReadOnly = useReadOnly() !== null;
  const selected =
    selectedKey === null
      ? undefined
      : table.rows.find((row) => table.rowKey(row) === selectedKey);
  const onKeyDown = useShortcuts([
    {
      shortcut: "Mod+N",
      run: () => onCreate?.(),
      isEnabled: onCreate !== undefined && !isReadOnly,
    },
  ]);
  return (
    <Page
      title={title}
      subtitle={subtitle}
      actions={
        actions === undefined && onCreate === undefined ? undefined : (
          <>
            {actions}
            {onCreate !== undefined && (
              <WriteButton
                type="button"
                isNew
                variant={UIVariant.PRIMARY}
                size={UISize.SMALL}
                onClick={onCreate}
              >
                {createLabel ?? words.create}
              </WriteButton>
            )}
          </>
        )
      }
    >
      {/* The keys of the whole screen; each pane keeps its own. */}
      <div className="hd-list-detail" onKeyDown={onKeyDown}>
        <div ref={listRef} className="hd-list-detail__list">
          <TableCard toolbar={toolbar} isFill>
            <VirtualTable<Row>
              {...table}
              label={
                label ?? (typeof title === "string" ? title : words.detail)
              }
              onOpen={(row) => {
                onSelect(row);
                // The pane is always there; its content follows the selection.
                detailRef.current?.focus();
              }}
              onActiveChange={followCursor ? onSelect : undefined}
              activeKey={selectedKey}
            />
          </TableCard>
        </div>
        <section
          ref={detailRef}
          className="hd-list-detail__detail"
          aria-label={words.detail}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.defaultPrevented) return;
            event.preventDefault();
            listRef.current
              ?.querySelector<HTMLElement>('[role="grid"]')
              ?.focus();
          }}
        >
          {pending !== null ? (
            <>
              <h2 className="hd-list-detail__title">{pending.title}</h2>
              {pending.content}
            </>
          ) : selected === undefined ? (
            <p className="hd-list-detail__empty">{words.noSelection}</p>
          ) : (
            <>
              <h2 className="hd-list-detail__title">
                {detailTitle?.(selected) ?? words.detail}
              </h2>
              {renderDetail(selected)}
            </>
          )}
        </section>
      </div>
    </Page>
  );
};

export type { ListDetailProps };
export { ListDetail };
