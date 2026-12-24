import type { KeyBinding } from "@handijitcom/app-kit";
import { Badge } from "@handijitcom/ui";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DragEvent, KeyboardEvent, ReactElement, ReactNode } from "react";

import { useAppKit } from "../../provider/app-kit-provider";
import { edgesOf, nextEdges, NO_EDGES } from "../../table/scroll-edges";
import type { Edges } from "../../table/scroll-edges";
import { PatternState } from "../pattern-state";
import type { EmptyContent } from "../pattern-state";

/** A column: a stage, a lift, a technician. */
type KanbanColumn = {
  id: string;
  title: string;
  /** The most cards it should hold; more turns the header to the warning tone (and says so). */
  limit?: number;
  /** What an empty column says, in the board's word ("Bu aşamada iş yok"); default `kanban.empty`. */
  emptyText?: string;
};

/** A card. Its order within a column is its order in `cards`. */
type KanbanCard = {
  id: string;
  columnId: string;
  title: string;
  subtitle?: string;
  /** A line under the title: a plate, a due time, a badge. */
  meta?: ReactNode;
  /** A coloured edge; never the only signal (say why in `subtitle` or `meta`). */
  tone?: "info" | "success" | "warning" | "danger";
  /** Not moved (a closed job). */
  isLocked?: boolean;
};

type KanbanBoardProps = {
  /** The board's accessible name ("Atölye panosu", "Adaylar"). */
  label: string;
  columns: readonly KanbanColumn[];
  cards: readonly KanbanCard[];
  /**
   * A card moved (dragged, or picked up with Space and dropped). Controlled: the move stands once
   * `cards` carries it. Without it the board does not move cards (SKT's board).
   */
  onMove?: (cardId: string, columnId: string, index: number) => void;
  /** Why a card may not go to a column (null: it may): a stage that needs a field first. */
  canMove?: (card: KanbanCard, columnId: string) => string | null;
  /** Enter or a click on a card. */
  onOpen?: (cardId: string) => void;
  /** The card's body instead of its title, subtitle and meta. */
  renderCard?: (card: KanbanCard) => ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: EmptyContent;
  testId?: string;
};

/** The board's keys. */
const KANBAN_KEYS: readonly KeyBinding[] = [
  {
    id: "kanban.move",
    shortcut: "ArrowRight",
    label: "Kayıtlar arasında gezin (oklar)",
    group: "Pano (kanban)",
    scope: "kanban",
  },
  {
    id: "kanban.open",
    shortcut: "Enter",
    label: "Kaydı aç",
    group: "Pano (kanban)",
    scope: "kanban",
  },
  {
    id: "kanban.pick",
    shortcut: " ",
    label: "Kaydı al / bırak",
    group: "Pano (kanban)",
    scope: "kanban",
  },
  {
    id: "kanban.cancel",
    shortcut: "Escape",
    label: "Taşımaktan vazgeç",
    group: "Pano (kanban)",
    scope: "kanban",
  },
];

type Picked = { cardId: string; column: number; index: number };

/** The cards of each column in order, with a picked card shown where it would land. */
const arrange = (
  columns: readonly KanbanColumn[],
  cards: readonly KanbanCard[],
  picked: Picked | null
): KanbanCard[][] => {
  const lists = columns.map((column) =>
    cards.filter(
      (card) => card.columnId === column.id && card.id !== picked?.cardId
    )
  );
  if (picked !== null) {
    const card = cards.find((item) => item.id === picked.cardId) as KanbanCard;
    (lists[picked.column] as KanbanCard[]).splice(picked.index, 0, card);
  }
  return lists;
};

/**
 * The `kanban` pattern: columns of cards, moved with the pointer or the keyboard (Space picks a
 * card up, the arrows carry it, Space drops it, Escape puts it back; every step announced), a
 * column's limit and a refused move that says why. Without `onMove` the cards stay where they
 * are and the arrows only move between them.
 */
const KanbanBoard = ({
  label,
  columns,
  cards,
  onMove,
  canMove,
  onOpen,
  renderCard,
  isLoading = false,
  error = null,
  onRetry,
  empty,
  testId,
}: KanbanBoardProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.kanban;
  const canDrag = onMove !== undefined;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  // Columns scrolled out of view on a side cast a shadow there: the cue that the board goes on.
  const [edges, setEdges] = useState<Edges>(NO_EDGES);
  const readEdges = (): void => {
    const element = columnsRef.current;
    if (element === null) return;
    const now = edgesOf(element);
    setEdges((previous) => nextEdges(previous, now));
  };
  const base = useId();
  const lists = useMemo(
    () => arrange(columns, cards, picked),
    [columns, cards, picked]
  );

  useLayoutEffect(() => {
    readEdges();
    const element = columnsRef.current;
    // Electron has it; a test page without it keeps the first reading.
    if (element === null || typeof ResizeObserver === "undefined")
      return undefined;
    const observer = new ResizeObserver(readEdges);
    observer.observe(element);
    return () => observer.disconnect();
  }, [columns.length, isLoading, error]);

  useEffect(() => {
    if (focusId === null) return;
    const target = [
      ...(boardRef.current as HTMLDivElement).querySelectorAll<HTMLElement>(
        "[data-card]"
      ),
    ].find((element) => element.dataset.card === focusId);
    target?.focus();
  }, [focusId, lists]);

  const position = (cardId: string): { column: number; index: number } => {
    const column = lists.findIndex((list) =>
      list.some((card) => card.id === cardId)
    );
    return {
      column,
      index: (lists[column] as KanbanCard[]).findIndex(
        (card) => card.id === cardId
      ),
    };
  };

  const refusal = (card: KanbanCard, columnId: string): string | null =>
    card.columnId === columnId ? null : (canMove?.(card, columnId) ?? null);

  const drop = (card: KanbanCard, column: number, index: number): void => {
    const target = columns[column] as KanbanColumn;
    const reason = refusal(card, target.id);
    if (reason !== null) {
      setAnnouncement(words.refused(card.title, reason));
      return;
    }
    (onMove as NonNullable<typeof onMove>)(card.id, target.id, index);
    setAnnouncement(words.dropped(card.title, target.title));
  };

  const onCardKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    card: KanbanCard
  ): void => {
    const { column, index } = position(card.id);
    // Every index asked for is a column's (clamped, or found by `nearest`).
    const list = (columnIndex: number): KanbanCard[] =>
      lists[columnIndex] as KanbanCard[];
    if (picked !== null && picked.cardId === card.id) {
      const step = (nextColumn: number, nextIndex: number): void => {
        const columnIndex = Math.max(
          0,
          Math.min(nextColumn, columns.length - 1)
        );
        const size =
          list(columnIndex).length - (columnIndex === column ? 1 : 0);
        const at = Math.max(0, Math.min(nextIndex, size));
        setPicked({ cardId: card.id, column: columnIndex, index: at });
        setAnnouncement(
          words.moved(
            card.title,
            (columns[columnIndex] as KanbanColumn).title,
            (at + 1).toLocaleString(locale)
          )
        );
      };
      const keys: Record<string, () => void> = {
        ArrowDown: () => step(column, index + 1),
        ArrowUp: () => step(column, index - 1),
        ArrowRight: () => step(column + 1, index),
        ArrowLeft: () => step(column - 1, index),
        " ": () => {
          setPicked(null);
          drop(card, column, index);
        },
        Enter: () => {
          setPicked(null);
          drop(card, column, index);
        },
        Escape: () => {
          setPicked(null);
          setAnnouncement(words.cancelled(card.title));
        },
      };
      const action = keys[event.key];
      if (action === undefined) return;
      event.preventDefault();
      action();
      return;
    }
    const focus = (columnIndex: number, at: number): void => {
      const target = list(columnIndex);
      // The column holds the focused card, or `nearest` found it holding some.
      const next = target[
        Math.max(0, Math.min(at, target.length - 1))
      ] as KanbanCard;
      setFocusId(next.id);
    };
    const nearest = (direction: 1 | -1): number => {
      for (
        let next = column + direction;
        next >= 0 && next < columns.length;
        next += direction
      )
        if (list(next).length > 0) return next;
      return column;
    };
    const keys: Record<string, () => void> = {
      ArrowDown: () => focus(column, index + 1),
      ArrowUp: () => focus(column, index - 1),
      ArrowRight: () => focus(nearest(1), index),
      ArrowLeft: () => focus(nearest(-1), index),
      Enter: () => onOpen?.(card.id),
      " ": () => {
        if (!canDrag || card.isLocked === true) return;
        setPicked({ cardId: card.id, column, index });
        setAnnouncement(
          words.pickedUp(card.title, (columns[column] as KanbanColumn).title)
        );
      },
    };
    const action = keys[event.key];
    if (action === undefined) return;
    event.preventDefault();
    action();
  };

  const onDropOn = (
    event: DragEvent<HTMLElement>,
    column: number,
    index: number
  ): void => {
    event.preventDefault();
    event.stopPropagation();
    const card = cards.find(
      (item) => item.id === event.dataTransfer.getData("text/plain")
    );
    if (card === undefined) return;
    drop(card, column, index);
  };

  const count = (value: number): string => value.toLocaleString(locale);
  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={columns.length === 0}
      empty={empty}
    >
      <div
        ref={boardRef}
        className="hd-kanban"
        role="region"
        aria-label={label}
        data-testid={testId}
      >
        {canDrag && (
          <p id={`${base}-help`} className="hd-visually-hidden">
            {words.instructions}
          </p>
        )}
        <div
          className={[
            "hd-kanban__frame",
            edges.start ? "hd-kanban__frame--start" : "",
            edges.end ? "hd-kanban__frame--end" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <div
            ref={columnsRef}
            className="hd-kanban__columns"
            onScroll={readEdges}
          >
            {columns.map((column, columnIndex) => {
              const list = lists[columnIndex] as KanbanCard[];
              const isOver =
                column.limit !== undefined && list.length > column.limit;
              const headingId = `${base}-${String(columnIndex)}`;
              return (
                <section
                  key={column.id}
                  className="hd-kanban__column"
                  aria-labelledby={headingId}
                  data-over-limit={isOver || undefined}
                  onDragOver={
                    canDrag ? (event) => event.preventDefault() : undefined
                  }
                  onDrop={
                    canDrag
                      ? (event) => onDropOn(event, columnIndex, list.length)
                      : undefined
                  }
                >
                  <header className="hd-kanban__header">
                    <h3 id={headingId} className="hd-kanban__title">
                      {column.title}
                    </h3>
                    <Badge tone={isOver ? "warning" : "neutral"}>
                      {column.limit === undefined
                        ? count(list.length)
                        : words.limit(count(list.length), count(column.limit))}
                    </Badge>
                    {isOver && (
                      <span className="hd-visually-hidden">
                        {words.overLimit}
                      </span>
                    )}
                  </header>
                  {list.length === 0 ? (
                    <p className="hd-kanban__empty">
                      {column.emptyText ?? words.empty}
                    </p>
                  ) : (
                    <ul className="hd-kanban__cards">
                      {list.map((card, index) => (
                        <li
                          key={card.id}
                          onDragOver={
                            canDrag
                              ? (event) => event.preventDefault()
                              : undefined
                          }
                          onDrop={
                            canDrag
                              ? (event) => onDropOn(event, columnIndex, index)
                              : undefined
                          }
                        >
                          <div
                            className="hd-kanban__card"
                            data-card={card.id}
                            data-tone={card.tone}
                            data-picked={
                              picked?.cardId === card.id || undefined
                            }
                            role="button"
                            tabIndex={0}
                            aria-describedby={
                              canDrag ? `${base}-help` : undefined
                            }
                            // Pressed only while it is held: a card is no toggle.
                            aria-pressed={
                              picked?.cardId === card.id || undefined
                            }
                            draggable={canDrag && card.isLocked !== true}
                            onDragStart={(event) => {
                              event.dataTransfer.setData("text/plain", card.id);
                              event.dataTransfer.effectAllowed = "move";
                            }}
                            onKeyDown={(event) => {
                              onCardKeyDown(event, card);
                            }}
                            onFocus={() => {
                              setFocusId(card.id);
                              if (picked !== null && picked.cardId !== card.id)
                                setPicked(null);
                            }}
                            onClick={() => onOpen?.(card.id)}
                          >
                            {renderCard?.(card) ?? (
                              <>
                                <strong>{card.title}</strong>
                                {card.subtitle !== undefined && (
                                  <span>{card.subtitle}</span>
                                )}
                                {card.meta}
                              </>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </div>
        <p className="hd-visually-hidden" role="status">
          {announcement}
        </p>
      </div>
    </PatternState>
  );
};

export type { KanbanBoardProps, KanbanCard, KanbanColumn };
export { KANBAN_KEYS, KanbanBoard };
