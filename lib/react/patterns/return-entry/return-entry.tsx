import { failureText } from "@handijitcom/app-kit";
import type { KeyBinding } from "@handijitcom/app-kit";
import {
  Alert,
  Badge,
  Button,
  Progress,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { BadgeTone } from "@handijitcom/ui";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { useShortcuts } from "../../keymap/use-shortcuts";
import { useAppKit } from "../../provider/app-kit-provider";
import { useReadOnly } from "../../read-only/read-only-provider";
import { WriteButton } from "../../read-only/write-button";
import { PatternState } from "../pattern-state";
import type { EmptyContent } from "../pattern-state";

/** Where a row of the return stands. */
type ReturnStatus = "pending" | "done" | "skipped" | "failed";

/** A row coming back from the field or a printed sheet: a visit, a member, a meter. */
type ReturnItem = {
  id: string;
  title: string;
  subtitle?: string;
  status: ReturnStatus;
};

type ReturnEntryProps = {
  /** The queue's accessible name ("Saha dönüşü", "Yoklama föyü"). */
  label: string;
  items: readonly ReturnItem[];
  /** The row on screen. */
  currentId: string | null;
  onSelect: (id: string) => void;
  /** The row's fields (the program keeps their values). */
  renderForm: (item: ReturnItem) => ReactNode;
  /**
   * Saves the row (Ctrl+Enter / ⌘↵); the next waiting row opens. A rejection's sentence stays on
   * the row, which stays open.
   */
  onSubmit: (item: ReturnItem) => Promise<void>;
  /** Leaves the row for later (Alt+S); the next waiting row opens. */
  onSkip?: (item: ReturnItem) => void;
  /** Buttons for the whole queue ("Hepsini uygun kapat"). */
  bulkActions?: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: EmptyContent;
  testId?: string;
};

/** The return entry's keys. */
const RETURN_ENTRY_KEYS: readonly KeyBinding[] = [
  {
    id: "return.save",
    shortcut: "Mod+Enter",
    label: "Kaydet, sonrakine geç",
    group: "Dönüş girişi",
    scope: "return",
  },
  {
    id: "return.skip",
    shortcut: "Alt+S",
    label: "Atla",
    group: "Dönüş girişi",
    scope: "return",
  },
  {
    id: "return.previous",
    shortcut: "Alt+ArrowUp",
    label: "Önceki satır",
    group: "Dönüş girişi",
    scope: "return",
  },
  {
    id: "return.next",
    shortcut: "Alt+ArrowDown",
    label: "Sonraki satır",
    group: "Dönüş girişi",
    scope: "return",
  },
];

const TONES: Record<ReturnStatus, BadgeTone> = {
  pending: "neutral",
  done: "info",
  skipped: "warning",
  failed: "danger",
};

/**
 * The `donus-girisi` pattern (catalog Ç28): what came back from the field or a printed sheet,
 * entered row after row without the mouse. The queue shows every row and how far the entry is;
 * the open row's fields take the focus; ⌘↵ / Ctrl+Enter saves and opens the next waiting row,
 * Alt+S skips it, Alt+↑ ↓ move between rows. A refused save keeps the row open and says why.
 */
const ReturnEntry = ({
  label,
  items,
  currentId,
  onSelect,
  renderForm,
  onSubmit,
  onSkip,
  bulkActions,
  isLoading = false,
  error = null,
  onRetry,
  empty,
  testId,
}: ReturnEntryProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.returnEntry;
  const isReadOnly = useReadOnly() !== null;
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const index = items.findIndex((item) => item.id === currentId);
  const current = index === -1 ? undefined : items[index];
  const done = items.filter((item) => item.status === "done").length;
  const statusWords: Record<ReturnStatus, string> = {
    pending: words.pending,
    done: words.done,
    skipped: words.skipped,
    failed: words.failed,
  };

  // A problem belongs to its row: another row starts without one.
  const [problemFor, setProblemFor] = useState(currentId);
  if (problemFor !== currentId) {
    setProblemFor(currentId);
    setProblem(null);
  }

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>(
        "input, select, textarea, [contenteditable='true']"
      )
      ?.focus();
  }, [currentId]);

  /** The next row still waiting after this one (then from the top); null when none is. */
  const nextWaiting = (from: number): ReturnItem | null => {
    const order = [...items.slice(from + 1), ...items.slice(0, from + 1)];
    return (
      order.find(
        (item) => item.status === "pending" || item.status === "failed"
      ) ?? null
    );
  };

  const goNext = (): void => {
    const next = nextWaiting(index);
    if (next !== null && next.id !== currentId) onSelect(next.id);
  };

  const submit = (): void => {
    if (current === undefined || isSaving || isReadOnly) return;
    setSaving(true);
    setProblem(null);
    onSubmit(current)
      .then(goNext)
      .catch((cause: unknown) => {
        setProblem(failureText(words.failed, cause));
      })
      .finally(() => {
        setSaving(false);
      });
  };

  // Offered only with a row open and `onSkip` given (the button, the shortcut's `isEnabled`).
  const skip = (): void => {
    (onSkip as NonNullable<typeof onSkip>)(current as ReturnItem);
    goNext();
  };

  const step = (delta: number): void => {
    const target = items[index + delta];
    if (target !== undefined) onSelect(target.id);
  };

  const onKeyDown = useShortcuts([
    {
      shortcut: "Mod+Enter",
      run: submit,
      isEnabled: current !== undefined && !isReadOnly,
    },
    {
      shortcut: "Alt+S",
      run: skip,
      isEnabled: current !== undefined && onSkip !== undefined,
    },
    { shortcut: "Alt+ArrowUp", run: () => step(-1) },
    { shortcut: "Alt+ArrowDown", run: () => step(1) },
  ]);

  const count = (value: number): string => value.toLocaleString(locale);
  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={items.length === 0}
      empty={empty}
    >
      <div className="hd-return" data-testid={testId} onKeyDown={onKeyDown}>
        <nav className="hd-return__queue" aria-label={label}>
          <div className="hd-return__progress">
            <span>{words.progress(count(done), count(items.length))}</span>
            <Progress
              value={done}
              max={items.length}
              label={words.progress(count(done), count(items.length))}
            />
          </div>
          {bulkActions}
          <ol className="hd-return__items">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="hd-return__item"
                  aria-current={item.id === currentId ? "step" : undefined}
                  onClick={() => {
                    onSelect(item.id);
                  }}
                >
                  <span className="hd-return__item-title">
                    <strong>{item.title}</strong>
                    {item.subtitle !== undefined && (
                      <span>{item.subtitle}</span>
                    )}
                  </span>
                  <Badge tone={TONES[item.status]}>
                    {statusWords[item.status]}
                  </Badge>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <section className="hd-return__form" aria-labelledby={headingId}>
          {current === undefined ? (
            <p id={headingId} className="hd-return__done">
              {nextWaiting(-1) === null ? words.allDone : words.queue}
            </p>
          ) : (
            <>
              <header className="hd-return__header">
                <h2 id={headingId} className="hd-return__title">
                  {current.title}
                </h2>
                {current.subtitle !== undefined && (
                  <p className="hd-return__subtitle">{current.subtitle}</p>
                )}
              </header>
              <div ref={formRef} className="hd-return__fields">
                {renderForm(current)}
              </div>
              {problem !== null && <Alert tone="danger">{problem}</Alert>}
              <footer className="hd-return__footer">
                <Button
                  type="button"
                  variant={UIVariant.GHOST}
                  size={UISize.SMALL}
                  disabled={index <= 0}
                  onClick={() => step(-1)}
                >
                  {words.previous}
                </Button>
                <Button
                  type="button"
                  variant={UIVariant.GHOST}
                  size={UISize.SMALL}
                  disabled={index >= items.length - 1}
                  onClick={() => step(1)}
                >
                  {words.next}
                </Button>
                <span className="hd-return__spacer" />
                {onSkip !== undefined && (
                  <Button
                    type="button"
                    variant={UIVariant.SECONDARY}
                    size={UISize.SMALL}
                    onClick={skip}
                  >
                    {words.skip}
                  </Button>
                )}
                <WriteButton
                  type="button"
                  variant={UIVariant.PRIMARY}
                  size={UISize.SMALL}
                  disabled={isSaving}
                  onClick={submit}
                >
                  {words.save}
                </WriteButton>
              </footer>
            </>
          )}
        </section>
      </div>
    </PatternState>
  );
};

export type { ReturnEntryProps, ReturnItem, ReturnStatus };
export { RETURN_ENTRY_KEYS, ReturnEntry };
