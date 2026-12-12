import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { AppKitProvider, ScreenErrorBoundary } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderInMain } from "./support";

const Broken = (): never => {
  throw new Error("render failed");
};

describe("ScreenErrorBoundary", () => {
  beforeEach(() => {
    // React reports a caught render error on the console; the test reads it from onError.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("should render the screen while nothing fails", async () => {
    renderInMain(
      <ScreenErrorBoundary>
        <p>ekran</p>
      </ScreenErrorBoundary>
    );
    expect(screen.getByText("ekran").textContent).toBe("ekran");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should show the error and a reload button when the screen fails", async () => {
    const onError = vi.fn();
    const onReload = vi.fn();
    renderInMain(
      <ScreenErrorBoundary onError={onError} onReload={onReload}>
        <Broken />
      </ScreenErrorBoundary>
    );
    expect(screen.getByText("Bir şeyler ters gitti").textContent).toBe(
      "Bir şeyler ters gitti"
    );
    expect(onError).toHaveBeenCalledTimes(1);
    const [error, stack] = onError.mock.calls[0] as [Error, string];
    expect(error.message).toBe("render failed");
    expect(stack).toContain("Broken");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden yükle" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  test("should fail quietly without onError, in the provider's words", () => {
    renderInMain(
      <AppKitProvider
        labels={{
          errors: {
            screenTitle: "Something went wrong",
            reload: "Reload",
          },
        }}
      >
        <ScreenErrorBoundary onReload={() => undefined}>
          <Broken />
        </ScreenErrorBoundary>
      </AppKitProvider>
    );
    expect(screen.getByText("Something went wrong").textContent).toBe(
      "Something went wrong"
    );
    expect(screen.getByRole("button", { name: "Reload" }).textContent).toBe(
      "Reload"
    );
  });

  test("should reload the window by default", () => {
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, reload },
    });
    try {
      renderInMain(
        <ScreenErrorBoundary>
          <Broken />
        </ScreenErrorBoundary>
      );
      fireEvent.click(screen.getByRole("button", { name: "Yeniden yükle" }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: original,
      });
    }
  });

  test("should pass an empty stack when React gives none", () => {
    const onError = vi.fn();
    const boundary = new ScreenErrorBoundary({ children: null, onError });
    const error = new Error("lost");
    boundary.componentDidCatch(error, { componentStack: null });
    expect(onError).toHaveBeenCalledWith(error, "");
  });
});
