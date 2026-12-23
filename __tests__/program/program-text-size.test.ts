import { describe, expect, test, vi } from "vitest";

import { TEXT_SIZES } from "../../lib/index";
import {
  createProgramTextSize,
  TEXT_SIZE_FACTORS,
  textSizeSchema,
} from "../../lib/program/program-text-size";
import type { TextSize } from "../../lib/index";

const windowAt = (url: string) => {
  let onNavigate = (): void => undefined;
  let isDestroyed = false;
  const setZoomFactor = vi.fn();
  return {
    window: {
      isDestroyed: () => isDestroyed,
      webContents: {
        on: (_event: "did-navigate", listener: () => void) => {
          onNavigate = listener;
        },
        getURL: () => url,
        setZoomFactor,
      },
    },
    navigate: () => onNavigate(),
    destroy: () => {
      isDestroyed = true;
    },
    setZoomFactor,
  };
};

const sizes = (kept: TextSize = "normal") => {
  let value = { textSize: kept };
  return createProgramTextSize({
    store: () => ({
      get: () => value,
      set: async (patch) => (value = { ...value, ...patch }),
    }),
    isPage: (url) => url.startsWith("hd-app://"),
  });
};

describe("createProgramTextSize", () => {
  test("starts at the normal size, and each size is larger than the one before", () => {
    expect(textSizeSchema.parse({})).toEqual({ textSize: "normal" });
    expect(TEXT_SIZE_FACTORS.normal).toBe(1);
    const factors = TEXT_SIZES.map((size) => TEXT_SIZE_FACTORS[size]);
    expect(factors).toEqual(factors.toSorted((a, b) => a - b));
    expect(new Set(factors).size).toBe(4);
  });

  test("draws a page in the kept size as soon as it is there", () => {
    const text = sizes("large");
    const page = windowAt("hd-app://app/");
    text.watch(page.window);
    expect(page.setZoomFactor).not.toHaveBeenCalled();
    page.navigate();
    expect(page.setZoomFactor).toHaveBeenCalledWith(TEXT_SIZE_FACTORS.large);
    expect(text.handlers["program:text-size"](undefined, {} as never)).toBe(
      "large"
    );
  });

  test("a new size reaches every open page and never a printed document", async () => {
    const text = sizes();
    const page = windowAt("hd-app://app/");
    const other = windowAt("hd-app://app/mutfak");
    const document = windowAt("data:text/html,x");
    const closed = windowAt("hd-app://app/");
    const forgotten = windowAt("hd-app://app/");
    for (const { window } of [page, other, document, closed, forgotten])
      text.watch(window);
    closed.destroy();
    text.forget(forgotten.window);
    expect(
      await text.handlers["program:set-text-size"](
        { size: "extra-large" },
        {} as never
      )
    ).toBe("extra-large");
    for (const { setZoomFactor } of [page, other])
      expect(setZoomFactor).toHaveBeenLastCalledWith(
        TEXT_SIZE_FACTORS["extra-large"]
      );
    document.navigate();
    for (const { setZoomFactor } of [document, closed, forgotten])
      expect(setZoomFactor).not.toHaveBeenCalled();
  });
});
