import { act, fireEvent } from "@testing-library/react";
import { expect } from "vitest";
import type { Mock } from "vitest";

/**
 * The "every button" guard of the design standard (TASARIM §12): every button on screen does
 * something — the program's handler runs, or the screen changes (a menu opens, a tab is chosen).
 * Each click is undone with Escape, so a menu it opened does not hide the next button. The
 * current section or tab is skipped.
 */
const expectNoDeadButtons = (root: HTMLElement, handler: Mock): number => {
  const buttons = [
    ...root.querySelectorAll<HTMLButtonElement>("button"),
  ].filter(
    // The current section or tab is where the user already is: choosing it again changes nothing.
    (button) =>
      !button.disabled &&
      // ui's reasoned disabled button says why it waits instead of acting.
      button.getAttribute("aria-disabled") !== "true" &&
      // A scroll arrow of an overflowing strip is out of the tab order and hidden from readers.
      button.closest('[aria-hidden="true"]') === null &&
      !button.hasAttribute("aria-current") &&
      button.getAttribute("aria-selected") !== "true"
  );
  for (const button of buttons) {
    if (!button.isConnected) continue;
    const calls = handler.mock.calls.length;
    const before = document.body.innerHTML;
    act(() => {
      fireEvent.click(button);
    });
    const didSomething =
      handler.mock.calls.length > calls || document.body.innerHTML !== before;
    expect(didSomething, `dead button: ${button.outerHTML}`).toBe(true);
    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, {
        key: "Escape",
      });
    });
  }
  return buttons.length;
};

/** No technical trace on screen (TASARIM §9): no raw value, no label key, no object text. */
const expectNoRawKeys = (root: HTMLElement = document.body): void => {
  const text = root.textContent;
  expect(text).not.toMatch(/\b(undefined|null|NaN|true|false)\b/);
  expect(text).not.toMatch(/\[object |templates\.|labels\./);
};

export { expectNoDeadButtons, expectNoRawKeys };
