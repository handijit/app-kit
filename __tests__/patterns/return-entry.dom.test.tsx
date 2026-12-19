import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  ReadOnlyProvider,
  RETURN_ENTRY_KEYS,
  ReturnEntry,
} from "../../lib/react";
import type { ReturnEntryProps, ReturnItem } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const ITEMS: ReturnItem[] = [
  { id: "v1", title: "Ayşe Yılmaz", subtitle: "Kadıköy", status: "done" },
  { id: "v2", title: "Mehmet Kaya", status: "pending" },
  { id: "v3", title: "Zeynep Ak", subtitle: "Üsküdar", status: "skipped" },
  { id: "v4", title: "Ali Can", status: "failed" },
];

type Props = Partial<ReturnEntryProps> & { start?: string | null };

/** A queue that keeps its open row, as a program does. */
const Queue = ({ start = "v2", onSelect, ...props }: Props): ReactElement => {
  const [currentId, setCurrentId] = useState<string | null>(start);
  return (
    <ReturnEntry
      label="Saha dönüşü"
      items={ITEMS}
      currentId={currentId}
      onSelect={(id) => {
        onSelect?.(id);
        setCurrentId(id);
      }}
      renderForm={(item) => <input aria-label={`${item.title} sayaç`} />}
      onSubmit={() => Promise.resolve()}
      testId="return"
      {...props}
    />
  );
};

const root = (): HTMLElement => screen.getByTestId("return");
const press = (key: string, init: Partial<KeyboardEventInit> = {}): boolean =>
  fireEvent.keyDown(document.activeElement as Element, { key, ...init });
const title = (): string | null =>
  document.querySelector(".hd-return__form h2, .hd-return__form p")
    ?.textContent ?? null;
const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe("ReturnEntry", () => {
  test("should show the queue, how far it is and the open row's fields focused", async () => {
    renderPattern(
      <Queue bulkActions={<button type="button">Hepsini uygun kapat</button>} />
    );
    const queue = screen.getByRole("navigation", { name: "Saha dönüşü" });
    expect(queue.querySelector(".hd-return__progress span")?.textContent).toBe(
      "1 / 4 girildi"
    );
    expect(
      within(queue)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toEqual([
      "Ayşe YılmazKadıköyGirildi",
      "Mehmet KayaBekliyor",
      "Zeynep AkÜsküdarAtlandı",
      "Ali CanKaydedilemedi",
    ]);
    expect(
      within(queue)
        .getByRole("button", { name: /Mehmet Kaya/ })
        .getAttribute("aria-current")
    ).toBe("step");
    expect(title()).toBe("Mehmet Kaya");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Mehmet Kaya sayaç" })
    );
    expect(screen.queryByRole("button", { name: "Atla" })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should document its keys", () => {
    expect(RETURN_ENTRY_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["return.save", "Mod+Enter"],
      ["return.skip", "Alt+S"],
      ["return.previous", "Alt+ArrowUp"],
      ["return.next", "Alt+ArrowDown"],
    ]);
  });

  test("should save with Ctrl+Enter and open the next waiting row", async () => {
    const onSubmit = vi.fn(() => Promise.resolve());
    renderPattern(<Queue onSubmit={onSubmit} />);
    press("Enter", { ctrlKey: true });
    await settle();
    expect(onSubmit).toHaveBeenCalledWith(ITEMS[1]);
    // The skipped row is not waiting; the failed one is.
    expect(title()).toBe("Ali Can");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Ali Can sayaç" })
    );
  });

  test("should go from the last row to the first waiting one", async () => {
    renderPattern(<Queue start="v4" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Kaydet, sonrakine geç" })
    );
    await settle();
    expect(title()).toBe("Mehmet Kaya");
  });

  test("should stay on the only waiting row once it is saved", async () => {
    const onSelect = vi.fn();
    renderPattern(
      <Queue
        items={[ITEMS[0] as ReturnItem, ITEMS[1] as ReturnItem]}
        onSelect={onSelect}
      />
    );
    press("Enter", { ctrlKey: true });
    await settle();
    expect(onSelect).not.toHaveBeenCalled();
    expect(title()).toBe("Mehmet Kaya");
  });

  test("should open nothing after a save when no row is waiting", async () => {
    const onSelect = vi.fn();
    renderPattern(
      <Queue
        items={[ITEMS[0] as ReturnItem, ITEMS[2] as ReturnItem]}
        start="v1"
        onSelect={onSelect}
      />
    );
    press("Enter", { ctrlKey: true });
    await settle();
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("should keep a refused row open, say why and save once at a time", async () => {
    let refuse: (cause: unknown) => void = () => undefined;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          refuse = reject;
        })
    );
    renderPattern(<Queue onSubmit={onSubmit} />);
    press("Enter", { ctrlKey: true });
    await settle();
    const save = screen.getByRole("button", {
      name: "Kaydet, sonrakine geç",
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    press("Enter", { ctrlKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => {
      refuse(new Error("Sayaç değeri düştü"));
      await Promise.resolve();
    });
    expect(title()).toBe("Mehmet Kaya");
    expect(screen.getByRole("alert").textContent).toBe(
      "Kaydedilemedi: Sayaç değeri düştü"
    );
    expect(save.disabled).toBe(false);
    expect(await violationsInBothThemes()).toEqual([]);
    // Another row starts without the problem.
    press("ArrowDown", { altKey: true });
    expect(title()).toBe("Zeynep Ak");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("should skip a row with Alt+S or its button", () => {
    const onSkip = vi.fn();
    renderPattern(<Queue onSkip={onSkip} />);
    press("s", { altKey: true });
    expect(onSkip).toHaveBeenLastCalledWith(ITEMS[1]);
    expect(title()).toBe("Ali Can");
    fireEvent.click(screen.getByRole("button", { name: "Atla" }));
    expect(onSkip).toHaveBeenLastCalledWith(ITEMS[3]);
    expect(title()).toBe("Mehmet Kaya");
  });

  test("should move between rows with Alt+arrows, its buttons and the queue", () => {
    renderPattern(<Queue />);
    press("ArrowUp", { altKey: true });
    expect(title()).toBe("Ayşe Yılmaz");
    expect(
      (screen.getByRole("button", { name: "Önceki" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    press("ArrowUp", { altKey: true });
    expect(title()).toBe("Ayşe Yılmaz");
    fireEvent.click(screen.getByRole("button", { name: "Sonraki" }));
    expect(title()).toBe("Mehmet Kaya");
    fireEvent.click(screen.getByRole("button", { name: "Önceki" }));
    expect(title()).toBe("Ayşe Yılmaz");
    fireEvent.click(screen.getByRole("button", { name: /Ali Can/ }));
    expect(title()).toBe("Ali Can");
    expect(
      (screen.getByRole("button", { name: "Sonraki" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    press("ArrowDown", { altKey: true });
    expect(title()).toBe("Ali Can");
  });

  test("should say what is left when no row is open", async () => {
    renderPattern(<Queue start={null} onSkip={vi.fn()} />);
    expect(title()).toBe("Sıradakiler");
    // Neither save nor skip without a row; the arrows have nowhere to go from none.
    expect(fireEvent.keyDown(root(), { key: "Enter", ctrlKey: true })).toBe(
      true
    );
    expect(fireEvent.keyDown(root(), { key: "s", altKey: true })).toBe(true);
    fireEvent.keyDown(root(), { key: "ArrowDown", altKey: true });
    expect(title()).toBe("Ayşe Yılmaz");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should say every row is in when none is waiting", () => {
    renderPattern(
      <Queue
        items={ITEMS.map((item) => ({ ...item, status: "done" as const }))}
        start="yok"
      />
    );
    expect(title()).toBe("Bütün satırlar girildi");
    expect(
      document.querySelector(".hd-return__progress span")?.textContent
    ).toBe("4 / 4 girildi");
  });

  test("should save nothing while the program is read only", async () => {
    const onSubmit = vi.fn(() => Promise.resolve());
    renderPattern(
      <ReadOnlyProvider
        notice={{
          message: "Lisansın süresi doldu.",
          tooltip: "Lisansın süresi doldu.",
        }}
      >
        <Queue onSubmit={onSubmit} />
      </ReadOnlyProvider>
    );
    const save = screen.getByRole("button", {
      name: "Kaydet, sonrakine geç",
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(press("Enter", { ctrlKey: true })).toBe(true);
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("should draw its loading, failed and empty states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderPattern(<Queue isLoading />);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Queue error="Dönüş okunamadı" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Queue items={[]} empty={{ title: "Dönüş yok" }} />);
    expect(screen.getByText("Dönüş yok").textContent).toBe("Dönüş yok");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
