import { toast, ToastHub } from "@handijitcom/ui";
import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { UndoButton } from "../../lib/react";
import type { UndoButtonProps, UndoStepLike } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const STEP: UndoStepLike = { label: "Cari kart düzenlendi" };

type Options = Partial<UndoButtonProps>;

const toolbar = (props: Options = {}): ReactElement => (
  <>
    <UndoButton step={STEP} onUndo={() => Promise.resolve(STEP)} {...props} />
    <ToastHub />
  </>
);

const button = (): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>("button", { name: /^Geri al/ });

const notices = (): string[] =>
  [
    ...screen
      .getByRole("region", { name: "Bildirimler" })
      .querySelectorAll('[role="status"], [role="alert"]'),
  ].map((notice) => notice.textContent ?? "");

/** Presses a key on `target` and lets the undo settle; true when the button took it. */
const press = async (
  init: KeyboardEventInit,
  target: Element = document.body
): Promise<boolean> => {
  let wasTaken = false;
  await act(async () => {
    wasTaken = !fireEvent.keyDown(target, init);
    await Promise.resolve();
  });
  return wasTaken;
};

const tooltipOf = async (): Promise<string | null> => {
  vi.useFakeTimers();
  act(() => {
    button().focus();
  });
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  vi.useRealTimers();
  return screen.getByRole("tooltip").textContent;
};

afterEach(() => {
  act(() => {
    toast.clear();
  });
});

describe("UndoButton", () => {
  test("should name the step it takes back and say it was taken back", async () => {
    const onUndo = vi.fn(() => Promise.resolve(STEP));
    renderUi(toolbar({ onUndo }));
    expect(button().getAttribute("aria-label")).toBe(
      "Geri al: Cari kart düzenlendi"
    );
    await act(async () => {
      fireEvent.click(button());
      await Promise.resolve();
    });
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(notices()).toEqual(["Geri alındı: Cari kart düzenlendi"]);
    expect(button().disabled).toBe(false);
  });

  test("should name the step main reports it took back", async () => {
    renderUi(
      toolbar({ onUndo: () => Promise.resolve({ label: "Fatura silindi" }) })
    );
    await act(async () => {
      fireEvent.click(button());
      await Promise.resolve();
    });
    expect(notices()).toEqual(["Geri alındı: Fatura silindi"]);
  });

  test("should say why the step could not be taken back", async () => {
    renderUi(
      toolbar({
        onUndo: () =>
          Promise.reject(
            new Error("Kayıt siz açtıktan sonra başka biri tarafından değişti.")
          ),
      })
    );
    await act(async () => {
      fireEvent.click(button());
      await Promise.resolve();
    });
    expect(notices()).toEqual([
      "Geri alınamadı: Kayıt siz açtıktan sonra başka biri tarafından değişti.",
    ]);
  });

  test("should say nothing changed when the reason is unknown", async () => {
    renderUi(
      toolbar({
        onUndo: () =>
          Promise.reject(new TypeError("Cannot read properties of undefined")),
      })
    );
    await act(async () => {
      fireEvent.click(button());
      await Promise.resolve();
    });
    expect(notices()).toEqual([
      "Geri alınamadı; kayıtlarınız değişmedi. Yeniden deneyin; sürerse programı kapatıp açın.",
    ]);
  });

  test("should be greyed with nothing to undo", async () => {
    const onUndo = vi.fn(() => Promise.resolve(null));
    renderUi(toolbar({ step: null, onUndo }));
    expect(button().getAttribute("aria-label")).toBe("Geri alınacak işlem yok");
    expect(button().disabled).toBe(true);
    await press({ key: "z", ctrlKey: true });
    expect(onUndo).not.toHaveBeenCalled();
    expect(notices()).toEqual([]);
  });

  test("should take one step at a time", async () => {
    let finish: (step: UndoStepLike | null) => void = () => undefined;
    const onUndo = vi.fn(
      () =>
        new Promise<UndoStepLike | null>((resolve) => {
          finish = resolve;
        })
    );
    renderUi(toolbar({ onUndo }));
    expect(await press({ key: "z", ctrlKey: true })).toBe(true);
    expect(button().disabled).toBe(true);
    expect(await press({ key: "z", ctrlKey: true })).toBe(true);
    expect(onUndo).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish(null);
      await Promise.resolve();
    });
    expect(notices()).toEqual(["Geri alındı: Cari kart düzenlendi"]);
    expect(button().disabled).toBe(false);
  });

  describe("shortcut", () => {
    test.each([
      ["Ctrl+Z", { key: "z", ctrlKey: true }, true],
      [
        "Ctrl+Z by its position",
        { key: "y", code: "KeyZ", ctrlKey: true },
        true,
      ],
      ["a plain Z", { key: "z" }, false],
      ["⌘Z off a Mac", { key: "z", metaKey: true }, false],
      ["Ctrl+Y", { key: "y", ctrlKey: true }, false],
    ])("should take %s: %s", async (_, init, takes) => {
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      renderUi(toolbar({ onUndo }));
      expect(await press(init)).toBe(takes);
      expect(onUndo).toHaveBeenCalledTimes(takes ? 1 : 0);
    });

    test("should take ⌘Z on a Mac and write it so", async () => {
      vi.stubGlobal("navigator", {
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Electron",
      });
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      renderUi(toolbar({ onUndo }));
      expect(await press({ key: "z", metaKey: true })).toBe(true);
      expect(onUndo).toHaveBeenCalledTimes(1);
      expect(await tooltipOf()).toBe("Geri al: Cari kart düzenlendi (⌘Z)");
    });

    test("should take the program's own shortcut", async () => {
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      renderUi(toolbar({ onUndo, shortcut: "Alt+Backspace" }));
      expect(await press({ key: "z", ctrlKey: true })).toBe(false);
      expect(await press({ key: "Backspace", altKey: true })).toBe(true);
      expect(onUndo).toHaveBeenCalledTimes(1);
      expect(await tooltipOf()).toBe("Geri al: Cari kart düzenlendi (Alt+⌫)");
    });

    test("should leave a text field's own undo alone", async () => {
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      renderUi(
        <>
          {toolbar({ onUndo })}
          <input aria-label="Ad" />
        </>
      );
      const field = screen.getByRole("textbox", { name: "Ad" });
      expect(await press({ key: "z", ctrlKey: true }, field)).toBe(false);
      expect(onUndo).not.toHaveBeenCalled();
    });

    test("should yield to an open dialog and to a listener that took the key", async () => {
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      const view = renderUi(
        <>
          {toolbar({ onUndo })}
          <button type="button" onKeyDown={(event) => event.preventDefault()}>
            Alan
          </button>
        </>
      );
      const taker = screen.getByRole("button", { name: "Alan" });
      expect(await press({ key: "z", ctrlKey: true }, taker)).toBe(true);
      expect(onUndo).not.toHaveBeenCalled();
      view.rerender(
        <>
          {toolbar({ onUndo })}
          <div role="dialog" aria-modal="true" aria-label="Tur" />
        </>
      );
      expect(await press({ key: "z", ctrlKey: true })).toBe(false);
      expect(onUndo).not.toHaveBeenCalled();
    });

    test("should have no shortcut when the program says so", async () => {
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      renderUi(toolbar({ onUndo, hasShortcut: false }));
      expect(await press({ key: "z", ctrlKey: true })).toBe(false);
      expect(onUndo).not.toHaveBeenCalled();
      expect(await tooltipOf()).toBe("Geri al: Cari kart düzenlendi");
    });

    test("should write the shortcut in its tooltip", async () => {
      renderUi(toolbar());
      expect(await tooltipOf()).toBe("Geri al: Cari kart düzenlendi (Ctrl+Z)");
    });

    test("should stop listening once it is gone", async () => {
      const onUndo = vi.fn(() => Promise.resolve(STEP));
      const view = renderUi(toolbar({ onUndo }));
      view.unmount();
      expect(await press({ key: "z", ctrlKey: true })).toBe(false);
      expect(onUndo).not.toHaveBeenCalled();
    });
  });

  test.each([
    ["with a step", STEP],
    ["with nothing to undo", null],
  ])("should pass axe in both themes %s", async (_, step) => {
    renderUi(<main>{toolbar({ step })}</main>);
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
