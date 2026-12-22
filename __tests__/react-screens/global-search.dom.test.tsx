import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { BoxSeam } from "react-bootstrap-icons";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { GlobalSearch } from "../../lib/react";
import type { GlobalSearchProps, SearchHit } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const HITS: SearchHit[] = [
  { id: 1, kind: "product", title: "Vida M6", subtitle: "Stok: 120" },
  { id: 7, kind: "contact", title: "Ayşe Yılmaz" },
  { id: 2, kind: "product", title: "Vida M8" },
];

type SearchOptions = Partial<GlobalSearchProps<SearchHit>>;

const box = (props: SearchOptions = {}): ReactElement => (
  <GlobalSearch<SearchHit>
    search={() => Promise.resolve(HITS)}
    onOpen={() => undefined}
    {...props}
  />
);

const input = (): HTMLInputElement =>
  screen.getByRole("combobox", { name: "Ara" });

const type = (text: string): void => {
  fireEvent.change(input(), { target: { value: text } });
};

/** Lets the debounce run out and the search's answer land. */
const settle = async (ms = 90): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

const press = (key: string, init: KeyboardEventInit = {}): boolean => {
  let wasTaken = false;
  act(() => {
    wasTaken = !fireEvent.keyDown(input(), { key, ...init });
  });
  return wasTaken;
};

const options = (): string[] =>
  screen.queryAllByRole("option").map((option) => option.textContent ?? "");

/** Fields of the page outside the box, removed after each test. */
const fields: HTMLElement[] = [];
const fieldOf = (tag: "input" | "textarea" | "div"): HTMLElement => {
  const element = document.createElement(tag);
  document.body.append(element);
  fields.push(element);
  return element;
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  for (const field of fields.splice(0)) field.remove();
});

describe("GlobalSearch", () => {
  test("should search the trimmed query after the pause and list the hits", async () => {
    const search = vi.fn(() => Promise.resolve(HITS));
    renderUi(
      box({
        search,
        icons: { product: <BoxSeam data-testid="product-icon" /> },
        kindLabels: { product: "Ürün" },
        tourId: "search",
      })
    );
    expect(input().getAttribute("placeholder")).toBe("Ara");
    expect(
      document.querySelector(".hd-search")?.getAttribute("data-tour")
    ).toBe("search");
    fireEvent.focus(input());
    type("  vida ");
    await settle(89);
    expect(search).not.toHaveBeenCalled();
    await settle(1);
    expect(search).toHaveBeenCalledWith("vida");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    const list = screen.getByRole("listbox", { name: "Arama sonuçları" });
    expect(input().getAttribute("aria-controls")).toBe(list.id);
    expect(options()).toEqual([
      "Vida M6Stok: 120Ürün",
      "Ayşe Yılmaz",
      "Vida M8Ürün",
    ]);
    expect(within(list).getAllByTestId("product-icon")).toHaveLength(2);
    const [first] = screen.getAllByRole("option");
    expect(first?.getAttribute("aria-selected")).toBe("true");
    expect(input().getAttribute("aria-activedescendant")).toBe(first?.id);
  });

  test("should search once the typing pauses for its own time", async () => {
    const search = vi.fn(() => Promise.resolve(HITS));
    renderUi(box({ search, debounceMs: 300, placeholder: "Ürün, cari…" }));
    expect(input().getAttribute("placeholder")).toBe("Ürün, cari…");
    type("v");
    await settle(200);
    type("vi");
    await settle(200);
    expect(search).not.toHaveBeenCalled();
    await settle(100);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith("vi");
  });

  test("should ask nothing for a blank query and show no list", async () => {
    const search = vi.fn(() => Promise.resolve(HITS));
    renderUi(box({ search }));
    fireEvent.focus(input());
    type("   ");
    await settle();
    expect(search).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input().getAttribute("aria-expanded")).toBe("false");
  });

  test("should drop the answer of a query typed over", async () => {
    let answer: (hits: SearchHit[]) => void = () => undefined;
    const search = vi
      .fn<(query: string) => Promise<readonly SearchHit[]>>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          })
      )
      .mockResolvedValue([HITS[1] as SearchHit]);
    renderUi(box({ search }));
    fireEvent.focus(input());
    type("vi");
    await settle();
    type("ay");
    await settle();
    await act(async () => {
      answer(HITS);
      await Promise.resolve();
    });
    expect(options()).toEqual(["Ayşe Yılmaz"]);
  });

  test("should drop the failure of a query typed over", async () => {
    let refuse: (cause: Error) => void = () => undefined;
    const search = vi
      .fn<(query: string) => Promise<readonly SearchHit[]>>()
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            refuse = reject;
          })
      )
      .mockResolvedValue(HITS);
    renderUi(box({ search }));
    fireEvent.focus(input());
    type("vi");
    await settle();
    type("vid");
    await settle();
    await act(async () => {
      refuse(new Error("gone"));
      await Promise.resolve();
    });
    expect(options()).toHaveLength(3);
  });

  test("should say when nothing matched and when the search failed", async () => {
    const search = vi
      .fn<(query: string) => Promise<readonly SearchHit[]>>()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("offline"));
    renderUi(box({ search }));
    fireEvent.focus(input());
    type("zz");
    await settle();
    expect(options()).toEqual(["Eşleşen kayıt yok; başka bir sözcük deneyin."]);
    const [empty] = screen.getAllByRole("option");
    expect(empty?.getAttribute("aria-disabled")).toBe("true");
    expect(input().getAttribute("aria-activedescendant")).toBeNull();
    type("zzz");
    await settle();
    expect(options()).toEqual(["Arama yapılamadı; yeniden deneyin."]);
  });

  describe("keyboard", () => {
    test("should move through the hits with the arrows, within their ends", async () => {
      renderUi(box());
      fireEvent.focus(input());
      type("vida");
      await settle();
      const selected = (): string | undefined =>
        screen
          .getAllByRole("option")
          .find((option) => option.getAttribute("aria-selected") === "true")
          ?.textContent ?? undefined;
      expect(press("ArrowUp")).toBe(true);
      expect(selected()).toBe("Vida M6Stok: 120");
      press("ArrowDown");
      expect(selected()).toBe("Ayşe Yılmaz");
      press("ArrowDown");
      press("ArrowDown");
      expect(selected()).toBe("Vida M8");
      press("ArrowUp");
      expect(selected()).toBe("Ayşe Yılmaz");
      fireEvent.mouseEnter(screen.getAllByRole("option")[2] as HTMLElement);
      expect(selected()).toBe("Vida M8");
    });

    test("should open the chosen hit on Enter and clear the box", async () => {
      const onOpen = vi.fn();
      renderUi(box({ onOpen }));
      input().focus();
      type("vida");
      await settle();
      press("ArrowDown");
      expect(press("Enter")).toBe(true);
      expect(onOpen).toHaveBeenCalledWith(HITS[1], { isScanned: false });
      expect(input().value).toBe("");
      expect(document.activeElement).not.toBe(input());
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    test("should do nothing on Enter in an empty box or with no hit", async () => {
      const search = vi.fn(() => Promise.resolve([] as SearchHit[]));
      const onOpen = vi.fn();
      renderUi(box({ search, onOpen }));
      expect(press("Enter")).toBe(true);
      expect(search).not.toHaveBeenCalled();
      type("zz");
      await settle();
      press("Enter");
      expect(search).toHaveBeenCalledTimes(1);
      expect(onOpen).not.toHaveBeenCalled();
    });

    test("should open a scanned code's record on the reader's Enter, before the typed answer", async () => {
      const search = vi.fn(() => Promise.resolve(HITS));
      const onOpen = vi.fn();
      renderUi(
        box({ search, onOpen, isScan: (query) => /^\d{13}$/.test(query) })
      );
      type("8690000000001");
      press("Enter");
      await settle(0);
      expect(search).toHaveBeenCalledWith("8690000000001");
      expect(onOpen).toHaveBeenCalledWith(HITS[0], { isScanned: true });
      expect(input().value).toBe("");
      // The typed query's own search was dropped with the box's text.
      await settle();
      expect(search).toHaveBeenCalledTimes(1);
    });

    test("should list the answer when an early Enter found nothing", async () => {
      const search = vi.fn(() => Promise.resolve([] as SearchHit[]));
      const onOpen = vi.fn();
      renderUi(box({ search, onOpen }));
      fireEvent.focus(input());
      type("zz");
      press("Enter");
      await settle(0);
      expect(onOpen).not.toHaveBeenCalled();
      expect(options()).toEqual([
        "Eşleşen kayıt yok; başka bir sözcük deneyin.",
      ]);
    });

    test("should say an early Enter's search failed", async () => {
      const search = vi.fn(() => Promise.reject(new Error("offline")));
      renderUi(box({ search }));
      fireEvent.focus(input());
      type("zz");
      press("Enter");
      await settle(0);
      expect(options()).toEqual(["Arama yapılamadı; yeniden deneyin."]);
    });

    test("should ask again on Enter after the query's search failed", async () => {
      const search = vi
        .fn<(query: string) => Promise<readonly SearchHit[]>>()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValue(HITS);
      const onOpen = vi.fn();
      renderUi(box({ search, onOpen }));
      fireEvent.focus(input());
      type("vida");
      await settle();
      expect(options()).toEqual(["Arama yapılamadı; yeniden deneyin."]);
      press("Enter");
      await settle(0);
      expect(search).toHaveBeenCalledTimes(2);
      expect(onOpen).toHaveBeenCalledWith(HITS[0], { isScanned: false });
    });

    test("should clear and leave on Escape, and leave other keys to the box", async () => {
      renderUi(box());
      input().focus();
      type("vida");
      expect(press("a")).toBe(false);
      expect(press("Escape")).toBe(false);
      expect(input().value).toBe("");
      expect(document.activeElement).toBe(document.body);
      await settle();
    });

    test.each([
      ["/ outside a field", { key: "/" }, () => document.body],
      [
        "Ctrl+K",
        { key: "k", code: "KeyK", ctrlKey: true },
        () => document.body,
      ],
      [
        "Ctrl+K in a field",
        { key: "K", code: "KeyK", ctrlKey: true },
        () => fieldOf("input"),
      ],
    ])("should focus the box on %s", (_, init, target) => {
      renderUi(box());
      type("eski");
      const from = target();
      const taken = !fireEvent.keyDown(from, init);
      expect(taken).toBe(true);
      expect(document.activeElement).toBe(input());
      expect(input().selectionStart).toBe(0);
      expect(input().selectionEnd).toBe(4);
    });

    test("should focus the box on ⌘K on a Mac and show the key", () => {
      vi.stubGlobal("navigator", {
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Electron",
      });
      renderUi(box());
      expect(document.querySelector(".hd-search__hint")?.textContent).toBe(
        "⌘K"
      );
      fireEvent.keyDown(document.body, {
        key: "k",
        code: "KeyK",
        metaKey: true,
      });
      expect(document.activeElement).toBe(input());
    });

    test("should leave Ctrl+F and ⌘F to the screen (the record list's own search)", () => {
      renderUi(box());
      expect(
        fireEvent.keyDown(document.body, {
          key: "f",
          code: "KeyF",
          ctrlKey: true,
        })
      ).toBe(true);
      expect(
        fireEvent.keyDown(document.body, {
          key: "f",
          code: "KeyF",
          metaKey: true,
        })
      ).toBe(true);
      expect(document.activeElement).toBe(document.body);
    });

    test.each([
      ["a text field", () => fieldOf("input")],
      ["a text area", () => fieldOf("textarea")],
      [
        "an editable element",
        () => {
          const element = fieldOf("div");
          Object.defineProperty(element, "isContentEditable", { value: true });
          return element;
        },
      ],
    ])("should leave / in %s to the field", (_, target) => {
      renderUi(box());
      const from = target();
      expect(fireEvent.keyDown(from, { key: "/" })).toBe(true);
      expect(document.activeElement).not.toBe(input());
    });

    test("should leave other keys alone", () => {
      renderUi(box());
      expect(fireEvent.keyDown(document.body, { key: "f" })).toBe(true);
      expect(document.activeElement).not.toBe(input());
    });

    test("should stop listening once it is gone", () => {
      const view = renderUi(box());
      view.unmount();
      expect(fireEvent.keyDown(document.body, { key: "/" })).toBe(true);
    });
  });

  describe("pointer", () => {
    test("should open a hit pressed with the pointer", async () => {
      const onOpen = vi.fn();
      renderUi(box({ onOpen, isScan: () => true }));
      input().focus();
      type("vida");
      await settle();
      const pressed = fireEvent.mouseDown(
        screen.getAllByRole("option")[2] as HTMLElement
      );
      expect(pressed).toBe(false);
      expect(onOpen).toHaveBeenCalledWith(HITS[2], { isScanned: false });
    });

    test("should close the list a moment after the box loses the focus", async () => {
      renderUi(box());
      fireEvent.focus(input());
      type("vida");
      await settle();
      fireEvent.blur(input());
      await settle(119);
      expect(screen.queryByRole("listbox")).not.toBeNull();
      await settle(1);
      expect(screen.queryByRole("listbox")).toBeNull();
      expect(input().value).toBe("vida");
    });

    test("should keep the list when the focus comes back in time", async () => {
      renderUi(box());
      fireEvent.focus(input());
      type("vida");
      await settle();
      fireEvent.blur(input());
      await settle(60);
      fireEvent.focus(input());
      await settle(200);
      expect(screen.queryByRole("listbox")).not.toBeNull();
    });

    test.each<[string, () => void]>([
      ["Escape", () => void press("Escape")],
      ["another text", () => type("cıvata")],
      ["leaving the box", () => fireEvent.blur(input())],
    ])("should not open Enter's late answer after %s (8.1)", async (_, act) => {
      const onOpen = vi.fn();
      const answers: ((hits: readonly SearchHit[]) => void)[] = [];
      const search = (query: string): Promise<readonly SearchHit[]> =>
        query === "cıvata"
          ? Promise.resolve([{ id: 9, kind: "product", title: "Cıvata" }])
          : new Promise((resolve) => {
              answers.push(resolve);
            });
      renderUi(box({ search, onOpen }));
      fireEvent.focus(input());
      type("vida");
      press("Enter");
      act();
      await settle();
      for (const answer of answers) answer(HITS);
      await settle();
      expect(onOpen).not.toHaveBeenCalled();
      expect(options()).not.toContain("Vida M8");
    });

    test("should say nothing of a late failure once the text changed (8.1)", async () => {
      let fail: () => void = () => undefined;
      const search = (query: string): Promise<readonly SearchHit[]> =>
        query === "vida"
          ? new Promise((_, reject) => {
              fail = () => reject(new Error("x"));
            })
          : Promise.resolve(HITS);
      renderUi(box({ search }));
      fireEvent.focus(input());
      type("vida");
      press("Enter");
      type("vid");
      await settle();
      fail();
      await settle();
      expect(options()).toHaveLength(3);
    });

    test("should drop its blur timer when it goes", async () => {
      const view = renderUi(box());
      fireEvent.focus(input());
      fireEvent.blur(input());
      view.unmount();
      expect(vi.getTimerCount()).toBe(0);
      await settle(200);
    });
  });

  test.each([
    ["closed", async (): Promise<void> => undefined],
    [
      "with hits",
      async (): Promise<void> => {
        fireEvent.focus(input());
        type("vida");
        await settle();
      },
    ],
    [
      "with nothing found",
      async (): Promise<void> => {
        fireEvent.focus(input());
        type("vida");
        await settle();
        type("zz");
        await settle();
      },
    ],
  ])("should pass axe in both themes %s", async (_, act) => {
    const search = (query: string): Promise<readonly SearchHit[]> =>
      Promise.resolve(query === "zz" ? [] : HITS);
    renderUi(<main>{box({ search, kindLabels: { product: "Ürün" } })}</main>);
    await act();
    vi.useRealTimers();
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
