import { ConfirmDialog } from "@handijitcom/ui";
import { render } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { hasOpenDialog } from "../../lib/react";

const appendDialog = (attributes: Record<string, string>): HTMLElement => {
  const element = document.createElement("div");
  for (const [name, value] of Object.entries(attributes))
    element.setAttribute(name, value);
  document.body.append(element);
  return element;
};

describe("hasOpenDialog", () => {
  test("should be false when nothing owns the keyboard", () => {
    expect(hasOpenDialog()).toBe(false);
  });

  test("should be true while a surface of ui is open", () => {
    // ui's dialog restores the page's scroll when it closes; jsdom has no scrolling.
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    const { rerender } = render(
      <ConfirmDialog
        isOpen
        onClose={() => undefined}
        onConfirm={() => undefined}
        title="Silinsin mi?"
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
      />
    );
    expect(hasOpenDialog()).toBe(true);
    rerender(
      <ConfirmDialog
        isOpen={false}
        onClose={() => undefined}
        onConfirm={() => undefined}
        title="Silinsin mi?"
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
      />
    );
    expect(hasOpenDialog()).toBe(false);
  });

  test("should be true while a modal dialog drawn outside ui is open", () => {
    const tour = appendDialog({ role: "dialog", "aria-modal": "true" });
    expect(hasOpenDialog()).toBe(true);
    tour.remove();
  });

  test("should be true while a native dialog of a program is open", () => {
    const screen = document.createElement("dialog");
    document.body.append(screen);
    expect(hasOpenDialog()).toBe(false);
    screen.showModal();
    expect(hasOpenDialog()).toBe(true);
    screen.close();
    expect(hasOpenDialog()).toBe(false);
    screen.remove();
  });

  test("should be false for a non-modal dialog drawn outside ui", () => {
    const popover = appendDialog({ role: "dialog" });
    expect(hasOpenDialog()).toBe(false);
    popover.remove();
  });

  test("should look only inside the given root", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const tour = appendDialog({ role: "dialog", "aria-modal": "true" });
    expect(hasOpenDialog({ root })).toBe(false);
    root.append(tour);
    expect(hasOpenDialog({ root })).toBe(true);
    root.remove();
  });
});
