import { fireEvent, render, screen } from "@testing-library/react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { describe, expect, test, vi } from "vitest";

import type { ShortcutAction } from "../../lib/react";
import { currentPlatform, useShortcuts } from "../../lib/react";

const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/130.0 Electron/33.0";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Electron/33.0";

const onPlatform = (userAgent: string): void => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
};

const Screen = ({
  actions,
  onField,
}: {
  actions: readonly ShortcutAction[];
  onField?: (event: ReactKeyboardEvent) => void;
}) => {
  const onKeyDown = useShortcuts(actions);
  return (
    <div onKeyDown={onKeyDown} data-testid="root">
      <input aria-label="Ad" onKeyDown={onField} />
      <input type="checkbox" aria-label="Seçili" />
    </div>
  );
};

/** Presses a key on `target`; true when nothing prevented it. */
const press = (
  target: Element,
  key: string,
  init: KeyboardEventInit = {}
): boolean => fireEvent.keyDown(target, { key, ...init });

describe("currentPlatform", () => {
  test("should read the platform from the user agent", () => {
    onPlatform(MAC);
    expect(currentPlatform()).toBe("mac");
    onPlatform(WINDOWS);
    expect(currentPlatform()).toBe("windows");
    onPlatform("Mozilla/5.0 (X11; Linux x86_64)");
    expect(currentPlatform()).toBe("other");
  });
});

describe("useShortcuts", () => {
  test("should run Mod+S with ⌘ on a Mac and Ctrl elsewhere", () => {
    const save = vi.fn();
    render(<Screen actions={[{ shortcut: "Mod+S", run: save }]} />);
    const root = screen.getByTestId("root");
    onPlatform(MAC);
    expect(press(root, "s", { ctrlKey: true })).toBe(true);
    expect(save).not.toHaveBeenCalled();
    expect(press(root, "s", { metaKey: true })).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
    onPlatform(WINDOWS);
    expect(press(root, "s", { metaKey: true })).toBe(true);
    expect(press(root, "s", { ctrlKey: true })).toBe(false);
    expect(save).toHaveBeenCalledTimes(2);
  });

  test("should run only the first matching action and skip disabled ones", () => {
    onPlatform(WINDOWS);
    const off = vi.fn();
    const first = vi.fn();
    const second = vi.fn();
    render(
      <Screen
        actions={[
          { shortcut: "F2", run: off, isEnabled: false },
          { shortcut: "Enter", run: vi.fn() },
          { shortcut: "F2", run: first, isEnabled: true },
          { shortcut: "F2", run: second },
        ]}
      />
    );
    expect(press(screen.getByTestId("root"), "F2")).toBe(false);
    expect(off).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  test("should leave a key no action takes alone", () => {
    onPlatform(WINDOWS);
    const run = vi.fn();
    render(<Screen actions={[{ shortcut: "Mod+N", run }]} />);
    expect(press(screen.getByTestId("root"), "m", { ctrlKey: true })).toBe(
      true
    );
    expect(run).not.toHaveBeenCalled();
  });

  test("should leave a key another handler took alone", () => {
    onPlatform(WINDOWS);
    const run = vi.fn();
    render(
      <Screen
        actions={[{ shortcut: "Escape", run }]}
        onField={(event) => {
          event.preventDefault();
        }}
      />
    );
    expect(press(screen.getByRole("textbox"), "Escape")).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  test("should yield to a dialog that owns the keyboard", () => {
    onPlatform(WINDOWS);
    const run = vi.fn();
    render(<Screen actions={[{ shortcut: "Mod+S", run }]} />);
    const tour = document.createElement("div");
    tour.setAttribute("role", "dialog");
    tour.setAttribute("aria-modal", "true");
    document.body.append(tour);
    expect(press(screen.getByTestId("root"), "s", { ctrlKey: true })).toBe(
      true
    );
    expect(run).not.toHaveBeenCalled();
    tour.remove();
  });

  test("should work in a text field for modifier, function and Escape keys only", () => {
    onPlatform(WINDOWS);
    const ran: string[] = [];
    const action = (shortcut: string): ShortcutAction => ({
      shortcut,
      run: () => {
        ran.push(shortcut);
      },
    });
    render(
      <Screen
        actions={[
          action("n"),
          action("Delete"),
          action("Mod+S"),
          action("Alt+ArrowLeft"),
          action("Shift+F2"),
          action("Escape"),
        ]}
      />
    );
    const field = screen.getByRole("textbox");
    // Typed into the field: neither a plain letter nor Delete is a shortcut there.
    expect(press(field, "n")).toBe(true);
    expect(press(field, "Delete")).toBe(true);
    expect(press(field, "s", { ctrlKey: true })).toBe(false);
    expect(press(field, "ArrowLeft", { altKey: true })).toBe(false);
    expect(press(field, "F2", { shiftKey: true })).toBe(false);
    expect(press(field, "Escape")).toBe(false);
    expect(ran).toEqual(["Mod+S", "Alt+ArrowLeft", "Shift+F2", "Escape"]);
    // Outside a text field (a checkbox types nothing) every shortcut works.
    const checkbox = screen.getByRole("checkbox");
    expect(press(checkbox, "n")).toBe(false);
    expect(press(checkbox, "Delete")).toBe(false);
    expect(ran.slice(-2)).toEqual(["n", "Delete"]);
  });

  test("should follow inFields over the default in a text field", () => {
    onPlatform(WINDOWS);
    const plain = vi.fn();
    const save = vi.fn();
    render(
      <Screen
        actions={[
          { shortcut: "+", run: plain, inFields: true },
          { shortcut: "Mod+S", run: save, inFields: false },
        ]}
      />
    );
    const field = screen.getByRole("textbox");
    expect(press(field, "+")).toBe(false);
    expect(plain).toHaveBeenCalledTimes(1);
    expect(press(field, "s", { ctrlKey: true })).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  test("should keep one handler and read the latest actions", () => {
    onPlatform(WINDOWS);
    const before = vi.fn();
    const after = vi.fn();
    const handlers: ((event: ReactKeyboardEvent) => void)[] = [];
    const Probe = ({ run }: { run: () => void }) => {
      const onKeyDown = useShortcuts([{ shortcut: "F9", run }]);
      handlers.push(onKeyDown);
      return <div onKeyDown={onKeyDown} data-testid="probe" />;
    };
    const { rerender } = render(<Probe run={before} />);
    rerender(<Probe run={after} />);
    press(screen.getByTestId("probe"), "F9");
    expect(before).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
    expect(handlers[1]).toBe(handlers[0]);
  });
});
