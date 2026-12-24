import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { KANBAN_KEYS, KanbanBoard } from "../../lib/react";
import type {
  KanbanBoardProps,
  KanbanCard,
  KanbanColumn,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const COLUMNS: KanbanColumn[] = [
  { id: "todo", title: "Bekliyor", limit: 2 },
  { id: "doing", title: "İşlemde", limit: 1 },
  { id: "review", title: "Kontrol" },
  { id: "done", title: "Teslim" },
];

const CARDS: KanbanCard[] = [
  { id: "a", columnId: "todo", title: "34 AB 123", subtitle: "Fren" },
  { id: "b", columnId: "todo", title: "06 CD 456", tone: "danger" },
  {
    id: "c",
    columnId: "todo",
    title: "35 EF 789",
    meta: <span>Bugün 14:00</span>,
  },
  { id: "d", columnId: "doing", title: "16 GH 012", tone: "warning" },
  {
    id: "e",
    columnId: "done",
    title: "41 IJ 345",
    tone: "info",
    isLocked: true,
  },
];

/** Moves a card as a program does once its engine agrees. */
const moved = (
  cards: readonly KanbanCard[],
  cardId: string,
  columnId: string,
  index: number
): KanbanCard[] => {
  const card = cards.find((item) => item.id === cardId) as KanbanCard;
  const rest = cards.filter((item) => item.id !== cardId);
  const inColumn = rest.filter((item) => item.columnId === columnId);
  const before = inColumn[index];
  const at = before === undefined ? rest.length : rest.indexOf(before);
  return [...rest.slice(0, at), { ...card, columnId }, ...rest.slice(at)];
};

type Props = Partial<KanbanBoardProps> & { isStatic?: boolean };

/** A board that keeps its cards, as a program does. */
const Board = ({ isStatic = false, onMove, ...props }: Props): ReactElement => {
  const [cards, setCards] = useState<readonly KanbanCard[]>(CARDS);
  return (
    <KanbanBoard
      label="Atölye panosu"
      columns={COLUMNS}
      cards={cards}
      onMove={
        isStatic
          ? undefined
          : (cardId, columnId, index) => {
              onMove?.(cardId, columnId, index);
              setCards((all) => moved(all, cardId, columnId, index));
            }
      }
      {...props}
    />
  );
};

const card = (id: string): HTMLElement =>
  document.querySelector(`[data-card="${id}"]`) as HTMLElement;
const column = (title: string): HTMLElement =>
  screen
    .getByRole("heading", { name: title })
    .closest("section") as HTMLElement;
const titlesIn = (title: string): string[] =>
  [...column(title).querySelectorAll<HTMLElement>("[data-card]")].map(
    (element) => element.dataset.card as string
  );
const press = (key: string): boolean =>
  fireEvent.keyDown(document.activeElement as Element, { key });
const focusOn = (element: HTMLElement): void => {
  act(() => {
    element.focus();
  });
};
const status = (): string => screen.getByRole("status").textContent;

/** A drag's data, as the browser carries it between dragstart and drop. */
const transfer = (): DataTransfer => {
  const data = new Map<string, string>();
  return {
    effectAllowed: "none",
    setData: (type: string, value: string) => {
      data.set(type, value);
    },
    getData: (type: string) => data.get(type) ?? "",
  } as unknown as DataTransfer;
};

describe("KanbanBoard", () => {
  test("an empty column says so in the board's word, or the kit's default", () => {
    renderPattern(
      <Board
        columns={[
          { id: "review", title: "Kontrol", emptyText: "Bu aşamada iş yok" },
          { id: "paused", title: "Beklemede" },
        ]}
      />
    );

    expect(column("Kontrol").textContent).toBe("Kontrol0Bu aşamada iş yok");
    expect(column("Beklemede").textContent).toBe(
      "Beklemede0Bu aşamada kayıt yok"
    );
  });

  test("should draw its columns, counts, limits and cards", async () => {
    renderPattern(<Board testId="board" />);
    const board = screen.getByRole("region", { name: "Atölye panosu" });
    expect(board.dataset.testid).toBe("board");
    expect(titlesIn("Bekliyor")).toEqual(["a", "b", "c"]);
    const todo = column("Bekliyor");
    expect(todo.dataset.overLimit).toBe("true");
    expect(todo.querySelector("header")?.textContent).toBe(
      "Bekliyor3 / 2sınır aşıldı"
    );
    expect(column("İşlemde").dataset.overLimit).toBeUndefined();
    expect(column("İşlemde").querySelector("header")?.textContent).toBe(
      "İşlemde1 / 1"
    );
    expect(column("Kontrol").textContent).toBe("Kontrol0Bu aşamada kayıt yok");
    expect(card("a").textContent).toBe("34 AB 123Fren");
    expect(card("c").textContent).toBe("35 EF 789Bugün 14:00");
    expect(card("b").dataset.tone).toBe("danger");
    expect(card("a").getAttribute("aria-pressed")).toBeNull();
    expect(card("a").draggable).toBe(true);
    expect(card("e").draggable).toBe(false);
    const help = document.getElementById(
      card("a").getAttribute("aria-describedby") as string
    );
    expect(help?.textContent).toBe(
      "Kaydı taşımak için Boşluk'a basın, oklarla yerini seçin, yeniden Boşluk'la bırakın; Esc vazgeçer."
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should show a shadow on each side that has columns scrolled out of view", () => {
    const width = vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockReturnValue(400);
    const scrollWidth = vi
      .spyOn(Element.prototype, "scrollWidth", "get")
      .mockReturnValue(1000);
    renderPattern(<Board />);
    const frame = document.querySelector(".hd-kanban__frame") as HTMLElement;
    const columns = document.querySelector(
      ".hd-kanban__columns"
    ) as HTMLElement;
    expect(frame.className).toBe("hd-kanban__frame hd-kanban__frame--end");
    act(() => {
      columns.scrollLeft = 600;
      fireEvent.scroll(columns);
    });
    expect(frame.className).toBe("hd-kanban__frame hd-kanban__frame--start");
    width.mockRestore();
    scrollWidth.mockRestore();
  });

  test("should read its edges again when its box resizes, and stop when it goes", () => {
    const callbacks: (() => void)[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe(): void {}
        disconnect(): void {
          disconnect();
        }
      }
    );
    const view = renderPattern(<Board />);
    const frame = document.querySelector(".hd-kanban__frame") as HTMLElement;
    expect(frame.className).toBe("hd-kanban__frame");
    const width = vi
      .spyOn(Element.prototype, "scrollWidth", "get")
      .mockReturnValue(1000);
    act(() => {
      for (const callback of callbacks) callback();
    });
    expect(frame.className).toBe("hd-kanban__frame hd-kanban__frame--end");
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
    width.mockRestore();
    vi.unstubAllGlobals();
  });

  test("should document its keys", () => {
    expect(KANBAN_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["kanban.move", "ArrowRight"],
      ["kanban.open", "Enter"],
      ["kanban.pick", " "],
      ["kanban.cancel", "Escape"],
    ]);
  });

  test.each([
    ["ArrowDown", "a", "b"],
    ["ArrowDown", "c", "c"],
    ["ArrowUp", "b", "a"],
    ["ArrowUp", "a", "a"],
    // The empty column is skipped; the row is kept where the column has one.
    ["ArrowRight", "c", "d"],
    ["ArrowRight", "d", "e"],
    ["ArrowRight", "e", "e"],
    ["ArrowLeft", "e", "d"],
    ["ArrowLeft", "d", "a"],
    ["ArrowLeft", "b", "b"],
  ])("should move with %s from card %s to card %s", (key, from, to) => {
    renderPattern(<Board />);
    focusOn(card(from));
    press(key);
    expect(document.activeElement).toBe(card(to));
  });

  test("should open a card with Enter or a click", () => {
    const onOpen = vi.fn();
    renderPattern(<Board onOpen={onOpen} />);
    focusOn(card("b"));
    press("Enter");
    expect(onOpen).toHaveBeenLastCalledWith("b");
    fireEvent.click(card("d"));
    expect(onOpen).toHaveBeenLastCalledWith("d");
  });

  test("should open nothing without onOpen and leave other keys alone", () => {
    renderPattern(<Board />);
    focusOn(card("a"));
    expect(press("Enter")).toBe(false);
    fireEvent.click(card("a"));
    expect(press("x")).toBe(true);
    expect(document.activeElement).toBe(card("a"));
  });

  test("should carry a picked card with the arrows and drop it with Space", async () => {
    const onMove = vi.fn();
    renderPattern(<Board onMove={onMove} />);
    focusOn(card("a"));
    press(" ");
    expect(card("a").getAttribute("aria-pressed")).toBe("true");
    expect(card("a").dataset.picked).toBe("true");
    expect(status()).toBe("34 AB 123 alındı, Bekliyor sütununda");
    expect(await violationsInBothThemes()).toEqual([]);
    press("ArrowDown");
    expect(titlesIn("Bekliyor")).toEqual(["b", "a", "c"]);
    expect(status()).toBe("34 AB 123: Bekliyor, 2. sıra");
    press("ArrowDown");
    press("ArrowDown");
    expect(titlesIn("Bekliyor")).toEqual(["b", "c", "a"]);
    expect(status()).toBe("34 AB 123: Bekliyor, 3. sıra");
    press("ArrowRight");
    expect(titlesIn("İşlemde")).toEqual(["d", "a"]);
    expect(document.activeElement).toBe(card("a"));
    press("ArrowUp");
    expect(titlesIn("İşlemde")).toEqual(["a", "d"]);
    press("ArrowRight");
    expect(titlesIn("Kontrol")).toEqual(["a"]);
    press("ArrowLeft");
    press("ArrowLeft");
    press("ArrowLeft");
    press("ArrowLeft");
    expect(titlesIn("Bekliyor")).toEqual(["a", "b", "c"]);
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowRight");
    expect(titlesIn("Teslim")).toEqual(["a", "e"]);
    expect(press("x")).toBe(true);
    press(" ");
    expect(onMove).toHaveBeenCalledWith("a", "done", 0);
    expect(status()).toBe("34 AB 123 Teslim sütununa bırakıldı");
    expect(titlesIn("Teslim")).toEqual(["a", "e"]);
    expect(card("a").getAttribute("aria-pressed")).toBeNull();
  });

  test("should say pressed only while a card is held", () => {
    renderPattern(<Board />);
    const pressed = () => [...document.querySelectorAll("[aria-pressed]")];
    expect(pressed()).toEqual([]);
    focusOn(card("a"));
    press(" ");
    expect(card("a").getAttribute("aria-pressed")).toBe("true");
    expect(pressed()).toHaveLength(1);
    expect(status()).toBe("34 AB 123 alındı, Bekliyor sütununda");
    press(" ");
    expect(pressed()).toEqual([]);
    expect(status()).toBe("34 AB 123 Bekliyor sütununa bırakıldı");
  });

  test("should drop a picked card with Enter too", () => {
    const onMove = vi.fn();
    renderPattern(<Board onMove={onMove} />);
    focusOn(card("d"));
    press(" ");
    press("ArrowRight");
    press("Enter");
    expect(onMove).toHaveBeenCalledWith("d", "review", 0);
    expect(titlesIn("Kontrol")).toEqual(["d"]);
  });

  test("should put a picked card back with Escape", () => {
    const onMove = vi.fn();
    renderPattern(<Board onMove={onMove} />);
    focusOn(card("b"));
    press(" ");
    press("ArrowRight");
    press("Escape");
    expect(onMove).not.toHaveBeenCalled();
    expect(titlesIn("Bekliyor")).toEqual(["a", "b", "c"]);
    expect(status()).toBe("06 CD 456 yerinde bırakıldı");
  });

  test("should put a picked card back when the focus goes to another card", () => {
    renderPattern(<Board />);
    focusOn(card("a"));
    press(" ");
    press("ArrowRight");
    focusOn(card("b"));
    expect(titlesIn("Bekliyor")).toEqual(["a", "b", "c"]);
    expect(card("a").getAttribute("aria-pressed")).toBeNull();
  });

  test("should say why a refused move cannot be made", () => {
    const onMove = vi.fn();
    const canMove = vi.fn((_: KanbanCard, columnId: string) =>
      columnId === "done" ? "önce fatura kesin" : null
    );
    renderPattern(<Board onMove={onMove} canMove={canMove} />);
    focusOn(card("d"));
    press(" ");
    press("ArrowRight");
    press("ArrowRight");
    press(" ");
    expect(onMove).not.toHaveBeenCalled();
    expect(status()).toBe("16 GH 012 taşınamadı: önce fatura kesin");
    // A move within its own column is never asked about.
    focusOn(card("a"));
    press(" ");
    press("ArrowDown");
    press(" ");
    expect(onMove).toHaveBeenCalledWith("a", "todo", 1);
    expect(canMove).toHaveBeenCalledTimes(1);
  });

  test("should not pick up a locked card", () => {
    renderPattern(<Board />);
    focusOn(card("e"));
    press(" ");
    expect(card("e").getAttribute("aria-pressed")).toBeNull();
    expect(status()).toBe("");
  });

  test("should move cards with the pointer", () => {
    const onMove = vi.fn();
    renderPattern(<Board onMove={onMove} />);
    const dataTransfer = transfer();
    fireEvent.dragStart(card("a"), { dataTransfer });
    expect(dataTransfer.getData("text/plain")).toBe("a");
    expect(dataTransfer.effectAllowed).toBe("move");
    // Over a card: before it.
    expect(
      fireEvent.dragOver(card("d").parentElement as HTMLElement, {
        dataTransfer,
      })
    ).toBe(false);
    fireEvent.drop(card("d").parentElement as HTMLElement, { dataTransfer });
    expect(onMove).toHaveBeenLastCalledWith("a", "doing", 0);
    expect(titlesIn("İşlemde")).toEqual(["a", "d"]);
    // Over a column: at its end.
    fireEvent.dragStart(card("b"), { dataTransfer });
    expect(fireEvent.dragOver(column("Kontrol"), { dataTransfer })).toBe(false);
    fireEvent.drop(column("Kontrol"), { dataTransfer });
    expect(onMove).toHaveBeenLastCalledWith("b", "review", 0);
    expect(titlesIn("Kontrol")).toEqual(["b"]);
    expect(status()).toBe("06 CD 456 Kontrol sütununa bırakıldı");
  });

  test("should ignore a drop that carries no card of the board", () => {
    const onMove = vi.fn();
    renderPattern(<Board onMove={onMove} />);
    fireEvent.drop(column("Kontrol"), { dataTransfer: transfer() });
    expect(onMove).not.toHaveBeenCalled();
  });

  test("should only show and move between cards without onMove", async () => {
    renderPattern(<Board isStatic renderCard={(item) => <b>{item.id}</b>} />);
    expect(screen.queryByText(/Boşluk'a basın/)).toBeNull();
    expect(card("a").textContent).toBe("a");
    expect(card("a").getAttribute("aria-pressed")).toBeNull();
    expect(card("a").getAttribute("aria-describedby")).toBeNull();
    expect(card("a").draggable).toBe(false);
    focusOn(card("a"));
    press(" ");
    expect(card("a").getAttribute("aria-pressed")).toBeNull();
    expect(status()).toBe("");
    expect(fireEvent.dragOver(column("Kontrol"))).toBe(true);
    expect(fireEvent.dragOver(card("a").parentElement as HTMLElement)).toBe(
      true
    );
    fireEvent.drop(column("Kontrol"), { dataTransfer: transfer() });
    fireEvent.drop(card("a").parentElement as HTMLElement, {
      dataTransfer: transfer(),
    });
    expect(titlesIn("Bekliyor")).toEqual(["a", "b", "c"]);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw its loading, failed and empty states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderPattern(<Board isLoading />);
    expect(screen.queryByRole("region")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Board error="Pano okunamadı" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Board columns={[]} empty={{ title: "Aşama tanımlanmadı" }} />);
    expect(screen.getByText("Aşama tanımlanmadı").textContent).toBe(
      "Aşama tanımlanmadı"
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
