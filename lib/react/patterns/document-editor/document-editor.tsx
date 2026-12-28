import { formatShortcut } from "@handijitcom/app-kit";
import type { KeyBinding } from "@handijitcom/app-kit";
import {
  Alert,
  Badge,
  Button,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { BadgeTone } from "@handijitcom/ui";
import { useRef } from "react";
import type { ReactElement, ReactNode } from "react";

import { useUnreadableCheck } from "../../fields/use-unreadable-check";
import { currentPlatform, useShortcuts } from "../../keymap/use-shortcuts";
import { useAppKit } from "../../provider/app-kit-provider";
import { useReadOnly } from "../../read-only/read-only-provider";
import { WriteButton } from "../../read-only/write-button";
import { useFooterClearance } from "../../shell/footer-clearance";
import { EditableGrid } from "../editable-grid/editable-grid";
import type { GridChange, GridColumn } from "../editable-grid/editable-grid";
import { useWorking } from "../../working/use-working";
import { PatternState } from "../pattern-state";

/** A button of the document's bar, with its shortcut. */
type DocumentAction = {
  id: string;
  label: string;
  /** "Mod+S", "Mod+Enter", "Mod+P". */
  shortcut?: string;
  /** 8.25.1: when it answers a promise the button is at work until then. */
  run: () => void | Promise<void>;
  isPrimary?: boolean;
  /** A write (save, approve): greyed in the read-only mode. Default true. */
  isWrite?: boolean;
  isDisabled?: boolean;
};

/** A row of the totals ("Ara toplam", "KDV %20", "Genel toplam"), already written. */
type DocumentTotal = {
  label: string;
  value: ReactNode;
  isGrand?: boolean;
  /** A figure outside the total (the lines waiting for approval, the rejected ones): muted. */
  isMuted?: boolean;
};

/** A labelled value of the document's head ("Müşteri", "Plaka", "Kilometre"). */
type DocumentField = { label: string; value: ReactNode };

type DocumentEditorProps<Line> = {
  /** "Satış faturası SF-2026-0042". */
  title: ReactNode;
  /** The document's state ("Taslak", "Onaylı"). */
  status?: { label: string; tone?: BadgeTone };
  /**
   * A final document cannot change (data contract §9.1): the lines are read only and every
   * write action is greyed, with why (`finalNote`). A document that only locks its lines while
   * its own actions go on (a completed work order still delivered or reopened) is `lockedNote`.
   */
  isFinal?: boolean;
  /**
   * The sentence over a final document's lines, in its type's words ("Fatura kesildi; …").
   * Default the texts' `document.final`.
   */
  finalNote?: ReactNode;
  /**
   * The lines are locked but the document is not final: they read only, no line is added or
   * removed, and this sentence says why over them ("İş emri tamamlandı; …"). Every action stays
   * as its own `isDisabled` says: the document's flow decides, not the lock.
   */
  lockedNote?: ReactNode;
  /** The head's labelled values, laid out as the head's grid (label over value). */
  headFields?: readonly DocumentField[];
  /** More of the head after `headFields`: the party, the dates, the number, the warehouse. */
  header?: ReactNode;
  /** The lines' columns (`EditableGrid`): product, quantity, price, discount, VAT, total. */
  columns: readonly GridColumn<Line>[];
  lines: readonly Line[];
  lineKey: (line: Line) => string;
  /** Edited cells; the engine prices the lines again and the totals follow ("canlı toplam"). */
  onLinesChange: (changes: readonly GridChange<Line>[]) => void | Promise<void>;
  /** A new empty line (Enter or ↓ under the last one, or the button). */
  onAddLine?: () => void;
  /** 8.21: this many empty lines, for a paste longer than the document (`EditableGrid onAddRows`). */
  onAddLines?: (count: number) => void | Promise<void>;
  /** 8.25.2: one that answers a promise has its line at work until then (`EditableGrid`). */
  onRemoveLine?: (line: Line) => void | Promise<void>;
  /** Messages the engine keeps on cells (stock short, a price below cost). */
  lineErrors?: Readonly<Record<string, string>>;
  /** A line drawn muted: one that counts in no total (a rejected line). */
  isLineMuted?: (line: Line) => boolean;
  /**
   * The form that adds a line, drawn under the lines in place of the "Satır ekle" button; Enter
   * under the last line still calls `onAddLine` (which takes the focus to the form).
   */
  addForm?: ReactNode;
  totals: readonly DocumentTotal[];
  actions: readonly DocumentAction[];
  /** Under the lines: notes, attachments. */
  footer?: ReactNode;
  /** The engine's refusal of the last save or approval (`messageOf`). */
  problem?: string | null;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/** The document editor's keys besides its actions' own. */
const DOCUMENT_KEYS: readonly KeyBinding[] = [
  {
    id: "document.save",
    shortcut: "Mod+S",
    label: "Kaydet",
    group: "Belge",
    scope: "document",
  },
  {
    id: "document.approve",
    shortcut: "Mod+Enter",
    label: "Onayla",
    group: "Belge",
    scope: "document",
  },
  {
    id: "document.removeLine",
    shortcut: "Mod+Backspace",
    label: "Satırı sil",
    group: "Belge",
    scope: "document",
  },
];

/**
 * The `belge-duzenleyici` pattern: the document's head, its lines as a keyboard-filled sheet
 * (`EditableGrid`: Enter goes to the next line and adds one under the last), the totals the
 * engine computes again after every edit, and the bar of actions on their shortcuts (⌘S, ⌘↵ …).
 * A final document shows its lines read only, greys its writes and says why; a document whose
 * lines are locked while its flow goes on (`lockedNote`) only reads its lines.
 */
const DocumentEditor = <Line,>({
  title,
  status,
  isFinal = false,
  finalNote,
  lockedNote,
  headFields = [],
  header,
  columns,
  lines,
  lineKey,
  onLinesChange,
  onAddLine,
  onAddLines,
  onRemoveLine,
  lineErrors,
  isLineMuted,
  addForm,
  totals,
  actions,
  footer,
  problem = null,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: DocumentEditorProps<Line>): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.document;
  const platform = currentPlatform();
  const isReadOnly = useReadOnly() !== null;
  const actionsRef = useFooterClearance<HTMLDivElement>();
  const isLocked = isFinal || lockedNote !== undefined;
  // A form of its own adds the lines; else the button (a final or locked document adds none).
  const addButton =
    onAddLine !== undefined && !isLocked && addForm === undefined;
  const { isWorking, start } = useWorking();
  const rootRef = useRef<HTMLDivElement>(null);
  const unreadableIn = useUnreadableCheck();
  const act = ({ id, run, isWrite = true }: DocumentAction): void => {
    // A line's cell that could not be read holds its old value: the document is not written yet.
    const unreadable = isWrite ? unreadableIn(rootRef.current) : null;
    if (unreadable === null) void start(id, run);
    else toast.error(unreadable);
  };
  const onKeyDown = useShortcuts(
    actions
      .filter((action) => action.shortcut !== undefined)
      .map((action) => ({
        shortcut: action.shortcut as string,
        run: () => act(action),
        isEnabled:
          action.isDisabled !== true &&
          !((isFinal || isReadOnly) && action.isWrite !== false),
      }))
  );
  return (
    <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
      <div
        ref={rootRef}
        className="hd-document"
        data-testid={testId}
        onKeyDown={onKeyDown}
      >
        <header className="hd-document__header">
          <h2 className="hd-document__title">{title}</h2>
          {status !== undefined && (
            <Badge tone={status.tone ?? "neutral"}>{status.label}</Badge>
          )}
        </header>
        {(headFields.length > 0 || header !== undefined) && (
          <div className="hd-document__head">
            {headFields.map((field) => (
              <div key={field.label} className="hd-document__field">
                <span className="hd-document__label">{field.label}</span>
                <span className="hd-document__value">{field.value}</span>
              </div>
            ))}
            {header}
          </div>
        )}
        {isFinal ? (
          <Alert tone="info">
            <span>{finalNote ?? words.final}</span>
          </Alert>
        ) : (
          lockedNote !== undefined && (
            <Alert tone="info">
              <span>{lockedNote}</span>
            </Alert>
          )
        )}
        <section className="hd-document__lines" aria-label={words.lines}>
          {/* Nothing to say while the form that adds the first line stands right there. */}
          {(lines.length > 0 || isLocked || addForm === undefined) && (
            <EditableGrid<Line>
              label={words.lines}
              columns={columns}
              rows={lines}
              rowKey={lineKey}
              onChange={onLinesChange}
              errors={lineErrors}
              onAddRow={isLocked || isReadOnly ? undefined : onAddLine}
              onAddRows={onAddLines}
              onRemoveRow={isLocked || isReadOnly ? undefined : onRemoveLine}
              isRowMuted={isLineMuted}
              isReadOnly={isLocked || isReadOnly}
              empty={{
                title: words.noLines,
                action: addButton ? (
                  <WriteButton
                    type="button"
                    variant={UIVariant.PRIMARY}
                    size={UISize.SMALL}
                    onClick={onAddLine}
                  >
                    {words.addLine}
                  </WriteButton>
                ) : undefined,
              }}
            />
          )}
          {addButton && lines.length > 0 && (
            <WriteButton
              type="button"
              variant={UIVariant.GHOST}
              size={UISize.SMALL}
              onClick={onAddLine}
            >
              {words.addLine}
            </WriteButton>
          )}
          {!isLocked && addForm !== undefined && (
            <div className="hd-document__add">{addForm}</div>
          )}
        </section>
        <div className="hd-document__foot">
          <div className="hd-document__notes">{footer}</div>
          <dl className="hd-document__totals" aria-label={words.totals}>
            {totals.map((total) => (
              <div
                key={total.label}
                className="hd-document__total"
                data-grand={total.isGrand === true || undefined}
                data-muted={total.isMuted === true || undefined}
              >
                <dt>{total.label}</dt>
                <dd>{total.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {problem !== null && <Alert tone="danger">{problem}</Alert>}
        <div
          ref={actionsRef}
          className="hd-document__actions"
          role="group"
          aria-label={words.actions}
        >
          {actions.map((action) => {
            const content = (
              <>
                {action.label}
                {action.shortcut !== undefined && (
                  <kbd className="hd-document__key">
                    {formatShortcut(action.shortcut, platform)}
                  </kbd>
                )}
              </>
            );
            const variant =
              action.isPrimary === true
                ? UIVariant.PRIMARY
                : UIVariant.SECONDARY;
            const disabled =
              action.isDisabled === true ||
              (isFinal && action.isWrite !== false);
            return action.isWrite === false ? (
              <Button
                type="button"
                key={action.id}
                variant={variant}
                size={UISize.SMALL}
                disabled={disabled}
                isLoading={isWorking(action.id)}
                onClick={() => act(action)}
              >
                {content}
              </Button>
            ) : (
              <WriteButton
                type="button"
                key={action.id}
                variant={variant}
                size={UISize.SMALL}
                disabled={disabled}
                isLoading={isWorking(action.id)}
                onClick={() => act(action)}
              >
                {content}
              </WriteButton>
            );
          })}
        </div>
      </div>
    </PatternState>
  );
};

export type {
  DocumentAction,
  DocumentEditorProps,
  DocumentField,
  DocumentTotal,
};
export { DOCUMENT_KEYS, DocumentEditor };
