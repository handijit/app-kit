import { beforeEach, describe, expect, test, vi } from "vitest";

const m = vi.hoisted(() => ({
  createSecureWindow: vi.fn(),
  createWindowState: vi.fn(),
  track: vi.fn(),
}));
vi.mock("@handijitcom/electron/main", () => ({
  createSecureWindow: m.createSecureWindow,
  createWindowState: m.createWindowState,
}));

import { createProgramWindows } from "../../lib/program/program-windows";

type Store = { get: () => unknown; set: (place: unknown) => Promise<unknown> };

const fakeWindow = (page: number) => {
  const on = new Map<string, (event?: unknown) => void>();
  let isMinimized = false;
  return {
    webContents: { id: page },
    on: (name: string, listener: never) => on.set(name, listener),
    once: (name: string, listener: never) => on.set(name, listener),
    emit: (name: string, event?: unknown) => on.get(name)?.(event),
    minimize: () => (isMinimized = true),
    isMinimized: () => isMinimized,
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
    close: vi.fn(),
  };
};

const KITCHEN = { id: "kitchen", path: "/mutfak", title: "Mutfak ekranı" };
let page = 0;
const made: ReturnType<typeof fakeWindow>[] = [];
beforeEach(() => {
  made.length = 0;
  vi.clearAllMocks();
  m.createSecureWindow.mockImplementation(() => {
    const window = fakeWindow((page += 1));
    made.push(window);
    return window;
  });
  m.createWindowState.mockImplementation(async () => ({
    bounds: () => ({ x: 5, y: 6, width: 700, height: 500 }),
    track: m.track,
  }));
});

const setUp = () => {
  let kept: { windows: Record<string, unknown> } = {
    windows: { bar: "bar's place" },
  };
  const isReady = vi.fn(() => true);
  const onError = vi.fn();
  const windows = createProgramWindows({
    preload: "/p.cjs",
    policy: "policy" as never,
    places: () => ({
      get: () => kept,
      set: async (patch) => (kept = { ...kept, ...patch }),
    }),
    isReady,
    onError,
  });
  return { windows, isReady, onError, kept: () => kept };
};

describe("createProgramWindows", () => {
  test("should open the program's page under its own preload and rules, where the window was left", async () => {
    const { windows, onError, kept } = setUp();
    const window = await windows.open(KITCHEN);
    expect(window).toBe(made[0]);
    expect(m.createSecureWindow).toHaveBeenCalledWith({
      preload: "/p.cjs",
      policy: "policy",
      path: "/mutfak",
      title: "Mutfak ekranı",
      x: 5,
      y: 6,
      width: 700,
      height: 500,
      onLoadError: onError,
    });
    expect(m.track).toHaveBeenCalledWith(window);
    const { store } = m.createWindowState.mock.lastCall?.[0] as {
      store: Store;
    };
    expect(store.get()).toBeUndefined();
    await store.set("its place");
    expect(store.get()).toBe("its place");
    expect(kept()).toEqual({
      windows: { bar: "bar's place", kitchen: "its place" },
    });
    // The page's title is the program's name; the window keeps its own.
    const preventDefault = vi.fn();
    made[0]?.emit("page-title-updated", { preventDefault });
    expect(preventDefault).toHaveBeenCalled();
  });

  test("should open one window per id: two quick clicks too, a later one brings it forward", async () => {
    const { windows } = setUp();
    const [first, second] = await Promise.all([
      windows.open(KITCHEN),
      windows.open(KITCHEN),
    ]);
    expect(second).toBe(first);
    expect(await windows.open(KITCHEN)).toBe(first);
    expect(made).toHaveLength(1);
    expect(made[0]?.restore).not.toHaveBeenCalled();
    made[0]?.minimize();
    await windows.open(KITCHEN);
    expect(made[0]?.restore).toHaveBeenCalledTimes(1);
    expect(made[0]?.focus).toHaveBeenCalledTimes(2);
    await windows.open({ ...KITCHEN, id: "bar" });
    expect(windows.list()).toEqual(made);
    expect(windows.find(made[1]?.webContents.id as number)).toBe(made[1]);
    expect(windows.find(-1)).toBeUndefined();
    windows.closeAll();
    expect(made[1]?.close).toHaveBeenCalled();
    made[0]?.emit("closed");
    expect(windows.list()).toEqual([made[1]]);
    expect(await windows.open(KITCHEN)).toBe(made[2]);
  });

  test("should open none while the program is not ready, nor when it closed meanwhile", async () => {
    const { windows, isReady } = setUp();
    isReady.mockReturnValueOnce(false);
    expect(await windows.open(KITCHEN)).toBeNull();
    isReady.mockReturnValueOnce(true).mockReturnValueOnce(false);
    expect(await windows.open(KITCHEN)).toBeNull();
    expect(made).toHaveLength(0);
  });

  test.each([["/"], ["mutfak"], ["/a/b"], ["//evil.example"], ["/mutfak?x=1"]])(
    "should refuse the path %s",
    async (path) => {
      await expect(setUp().windows.open({ ...KITCHEN, path })).rejects.toThrow(
        TypeError
      );
      await expect(
        setUp().windows.open({ ...KITCHEN, id: "" })
      ).rejects.toThrow(TypeError);
    }
  );
});
