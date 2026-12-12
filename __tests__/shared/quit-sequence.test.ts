import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createQuitSequence } from "@handijitcom/app-kit";
import type { QuitWindow } from "@handijitcom/app-kit";

type FakeWindow = QuitWindow & {
  destroyed: boolean;
  /** Fires the "closed" listeners, as Electron does once the window is gone. */
  fireClosed: () => void;
  closeCalls: number;
};

const fakeWindow = (destroyed = false): FakeWindow => {
  let listeners: (() => void)[] = [];
  const window: FakeWindow = {
    destroyed,
    closeCalls: 0,
    isDestroyed: () => window.destroyed,
    close: () => {
      window.closeCalls += 1;
    },
    once: (_event, listener) => {
      listeners.push(listener);
    },
    fireClosed: () => {
      window.destroyed = true;
      const current = listeners;
      listeners = [];
      for (const listener of current) listener();
    },
  };
  return window;
};

const event = () => ({ preventDefault: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createQuitSequence", () => {
  test("should stop and quit at once when no window is open", async () => {
    const stop = vi.fn(async () => Promise.resolve());
    const quit = vi.fn();
    const sequence = createQuitSequence({
      windows: () => [fakeWindow(true)],
      stop,
      quit,
    });
    const first = event();
    sequence.onBeforeQuit(first);
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(quit).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(quit).toHaveBeenCalledTimes(1);
    // The quit app.quit starts again is let through.
    const second = event();
    sequence.onBeforeQuit(second);
    expect(second.preventDefault).toHaveBeenCalledTimes(0);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  test("should close the windows first and stop once they all closed", async () => {
    const windows = [fakeWindow(), fakeWindow()];
    const stop = vi.fn(async () => Promise.resolve());
    const quit = vi.fn();
    const sequence = createQuitSequence({ windows: () => windows, stop, quit });
    sequence.onBeforeQuit(event());
    expect(windows.map((window) => window.closeCalls)).toEqual([1, 1]);
    windows[0]?.fireClosed();
    expect(stop).toHaveBeenCalledTimes(0);
    // A second quit while closing is held, and starts nothing new.
    const again = event();
    sequence.onBeforeQuit(again);
    expect(again.preventDefault).toHaveBeenCalledTimes(1);
    expect(windows[1]?.closeCalls).toBe(1);
    windows[1]?.fireClosed();
    expect(stop).toHaveBeenCalledTimes(1);
    // While stopping, a quit is held too and onStay changes nothing.
    sequence.onStay();
    const stopping = event();
    sequence.onBeforeQuit(stopping);
    expect(stopping.preventDefault).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(quit).toHaveBeenCalledTimes(1);
  });

  test("should call the quit off when a window keeps its work", async () => {
    const kept = fakeWindow();
    const closed = fakeWindow();
    const stop = vi.fn(async () => Promise.resolve());
    const quit = vi.fn();
    const sequence = createQuitSequence({
      windows: () => [kept, closed],
      stop,
      quit,
    });
    sequence.onBeforeQuit(event());
    closed.fireClosed();
    sequence.onStay();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(stop).toHaveBeenCalledTimes(0);
    expect(quit).toHaveBeenCalledTimes(0);

    // The next quit: the window that stayed closes now. The first attempt's listener on it
    // fires too, but only the current attempt stops.
    sequence.onBeforeQuit(event());
    expect(kept.closeCalls).toBe(2);
    expect(closed.closeCalls).toBe(1);
    kept.fireClosed();
    expect(stop).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(quit).toHaveBeenCalledTimes(1);
  });

  test("should not stop when the last window closes after the quit was called off", () => {
    const window = fakeWindow();
    const stop = vi.fn(async () => Promise.resolve());
    const sequence = createQuitSequence({
      windows: () => [window],
      stop,
      quit: vi.fn(),
    });
    sequence.onBeforeQuit(event());
    sequence.onStay();
    window.fireClosed();
    expect(stop).toHaveBeenCalledTimes(0);
  });

  test("should ignore onStay before a quit", () => {
    const stop = vi.fn(async () => Promise.resolve());
    const sequence = createQuitSequence({
      windows: () => [],
      stop,
      quit: vi.fn(),
    });
    sequence.onStay();
    sequence.onBeforeQuit(event());
    expect(stop).toHaveBeenCalledTimes(1);
  });

  test("should quit even when stop fails", async () => {
    const quit = vi.fn();
    const sequence = createQuitSequence({
      windows: () => [],
      stop: async () => Promise.reject(new Error("data process gone")),
      quit,
    });
    sequence.onBeforeQuit(event());
    await vi.advanceTimersByTimeAsync(0);
    expect(quit).toHaveBeenCalledTimes(1);
  });

  test("should quit after the timeout when stop hangs", async () => {
    const quit = vi.fn();
    const sequence = createQuitSequence({
      windows: () => [],
      stop: async () => new Promise<never>(() => undefined),
      quit,
    });
    sequence.onBeforeQuit(event());
    await vi.advanceTimersByTimeAsync(4999);
    expect(quit).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(quit).toHaveBeenCalledTimes(1);
  });

  test("should take another timeout", async () => {
    const quit = vi.fn();
    const sequence = createQuitSequence({
      windows: () => [],
      stop: async () => new Promise<never>(() => undefined),
      quit,
      stopTimeoutMs: 100,
    });
    sequence.onBeforeQuit(event());
    await vi.advanceTimersByTimeAsync(100);
    expect(quit).toHaveBeenCalledTimes(1);
  });
});
