import { renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import { DEFAULT_LABELS } from "../../lib/index";
import { AppKitProvider, useAppKit } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderInMain } from "./support";

describe("AppKitProvider", () => {
  test("should give the Turkish defaults without a provider", () => {
    const { result } = renderHook(() => useAppKit());
    expect(result.current.labels).toBe(DEFAULT_LABELS);
    expect(result.current.locale).toBe("tr-TR");
    expect(result.current.reloadAll).toBeUndefined();
  });

  test("should give the defaults through a provider without props", () => {
    const { result } = renderHook(() => useAppKit(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <AppKitProvider>{children}</AppKitProvider>
      ),
    });
    expect(result.current.labels).toEqual(DEFAULT_LABELS);
    expect(result.current.locale).toBe("tr-TR");
    expect(result.current.reloadAll).toBeUndefined();
  });

  test("should lay the overrides over the defaults and pass locale and reload", () => {
    const reloadAll = vi.fn();
    const labels = { page: { back: "Back" } };
    const { result } = renderHook(() => useAppKit(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <AppKitProvider labels={labels} locale="en-GB" reloadAll={reloadAll}>
          {children}
        </AppKitProvider>
      ),
    });
    expect(result.current.labels.page.back).toBe("Back");
    expect(result.current.labels.page.backHint).toBe(
      DEFAULT_LABELS.page.backHint
    );
    expect(result.current.locale).toBe("en-GB");
    result.current.reloadAll?.();
    expect(reloadAll).toHaveBeenCalledTimes(1);
  });

  test("should keep the same value while its props stay the same", () => {
    const labels = { page: { back: "Back" } };
    const { result, rerender } = renderHook(() => useAppKit(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <AppKitProvider labels={labels}>{children}</AppKitProvider>
      ),
    });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  test("should render its children without violations", async () => {
    renderInMain(
      <AppKitProvider>
        <p>içerik</p>
      </AppKitProvider>
    );
    expect(screen.getByText("içerik").textContent).toBe("içerik");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
