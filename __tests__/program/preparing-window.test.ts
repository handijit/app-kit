import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  createPreparingWindow,
  PREPARING_COLOURS,
  PREPARING_TEXTS,
} from "../../lib/program/preparing-window";

/** A window as the module uses it. */
const fakeWindow = () => {
  const on = new Map<string, (event: { preventDefault: () => void }) => void>();
  const emit = (name: string) => {
    const preventDefault = vi.fn();
    on.get(name)?.({ preventDefault });
    return preventDefault;
  };
  return {
    emit,
    on: vi.fn((name: string, listener: never) => on.set(name, listener)),
    once: vi.fn((name: string, listener: never) => on.set(name, listener)),
    show: vi.fn(),
    hide: vi.fn(),
    focus: vi.fn(),
    restore: vi.fn(),
    isMinimized: vi.fn(() => false),
    loadURL: vi.fn<(url: string) => Promise<void>>(async () => undefined),
    destroy: vi.fn(() => void emit("closed")),
  };
};

let backups: string;
let launchedAt: number;
beforeEach(() => {
  backups = mkdtempSync(join(tmpdir(), "hd-preparing-"));
  vi.useFakeTimers();
  launchedAt = Date.now();
  vi.spyOn(performance, "now").mockImplementation(
    () => Date.now() - launchedAt
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  rmSync(backups, { recursive: true, force: true });
});

const setUp = (folder = backups) => {
  const window = fakeWindow();
  const createWindow = vi.fn<(options: object) => never>(() => window as never);
  const onError = vi.fn();
  const takeFocus = vi.fn();
  const isDark = vi.fn(() => false);
  const preparing = createPreparingWindow({
    name: 'Han Dijit <Oto> & "Servis"',
    backups: folder,
    createWindow,
    isDark,
    takeFocus,
    onError,
  });
  let finish = (): void => undefined;
  const opening = () =>
    new Promise<void>((resolve) => {
      finish = resolve;
    });
  return {
    window,
    createWindow,
    onError,
    takeFocus,
    isDark,
    preparing,
    begin: () => preparing.during(opening),
    finish: () => finish(),
  };
};
/** What the data process does before its first change of the schema. */
const copyBeforeMigration = () =>
  writeFileSync(join(backups, "surum-66-88-oncesi-2026.db"), "");

describe("the window of a long schema change", () => {
  test("should come 1.5 s after the launch, not before, and go with the program's own", async () => {
    const t = setUp();
    const opened = t.begin();
    copyBeforeMigration();
    vi.advanceTimersByTime(1_250);
    expect(t.createWindow).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(t.createWindow).toHaveBeenCalledTimes(1);
    expect(t.window.show).not.toHaveBeenCalled();
    t.window.emit("ready-to-show");
    expect(t.window.show).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(t.createWindow).toHaveBeenCalledTimes(1);
    t.finish();
    await opened;
    // The program's own window is still being drawn: nothing goes dark in between.
    expect(t.window.destroy).not.toHaveBeenCalled();
    t.preparing.close();
    expect(t.window.destroy).toHaveBeenCalledTimes(1);
    t.preparing.close();
    expect(t.window.destroy).toHaveBeenCalledTimes(1);
  });

  test("should never come in an ordinary start, however slow", async () => {
    // An earlier update's copy, a backup taken meanwhile: neither is a schema change.
    copyBeforeMigration();
    const t = setUp();
    const opened = t.begin();
    writeFileSync(join(backups, "oto-servis_otomatik.zip"), "");
    vi.advanceTimersByTime(120_000);
    t.finish();
    await opened;
    expect(t.createWindow).not.toHaveBeenCalled();
  });

  test("should not come once the change is over, nor for an installation without backups", async () => {
    const t = setUp();
    const opened = t.begin();
    copyBeforeMigration();
    vi.advanceTimersByTime(1_000);
    t.finish();
    await opened;
    vi.advanceTimersByTime(10_000);
    expect(t.createWindow).not.toHaveBeenCalled();

    const fresh = setUp(join(backups, "none"));
    void fresh.begin();
    vi.advanceTimersByTime(10_000);
    expect(fresh.createWindow).not.toHaveBeenCalled();
    fresh.finish();
  });

  test("should stop looking when the opening fails", async () => {
    const t = setUp();
    await expect(
      t.preparing.during(async () => {
        throw new Error("x");
      })
    ).rejects.toThrow("x");
    copyBeforeMigration();
    vi.advanceTimersByTime(10_000);
    expect(t.createWindow).not.toHaveBeenCalled();
  });

  test("should not let itself be closed while the records change, but at the computer's shutdown", () => {
    const t = setUp();
    void t.begin();
    copyBeforeMigration();
    vi.advanceTimersByTime(1_500);
    expect(t.createWindow.mock.lastCall?.[0]).toMatchObject({
      closable: false,
      webPreferences: { sandbox: true, javascript: false },
    });
    expect(t.window.emit("close")).toHaveBeenCalled();
    t.preparing.release();
    expect(t.window.emit("close")).not.toHaveBeenCalled();
    t.finish();
  });

  test("should leave sight but stay open when the start fails, so its message is not lost", () => {
    const t = setUp();
    t.preparing.hide();
    const late = setUp();
    void late.begin();
    copyBeforeMigration();
    vi.advanceTimersByTime(1_500);
    late.preparing.hide();
    expect(late.window.hide).toHaveBeenCalledTimes(1);
    // The last window closed would end the program on Windows and Linux, its message unread.
    expect(late.window.destroy).not.toHaveBeenCalled();
    // Drawn only now: it does not come back, and it no longer refuses the program's end.
    late.window.emit("ready-to-show");
    expect(late.window.show).not.toHaveBeenCalled();
    expect(late.window.emit("close")).not.toHaveBeenCalled();
    late.finish();
  });

  test("should come to the front when the program is opened again", () => {
    const t = setUp();
    t.preparing.focus();
    expect(t.takeFocus).not.toHaveBeenCalled();
    void t.begin();
    copyBeforeMigration();
    vi.advanceTimersByTime(1_500);
    t.preparing.focus();
    expect(t.window.restore).not.toHaveBeenCalled();
    t.window.isMinimized.mockReturnValue(true);
    t.preparing.focus();
    expect(t.window.restore).toHaveBeenCalledTimes(1);
    expect(t.window.show).toHaveBeenCalledTimes(2);
    expect(t.window.focus).toHaveBeenCalledTimes(2);
    expect(t.takeFocus).toHaveBeenCalledTimes(2);
    t.finish();
  });

  test("should say the program's name and the two sentences, without a percentage", () => {
    const t = setUp();
    t.isDark.mockReturnValue(true);
    void t.begin();
    copyBeforeMigration();
    vi.advanceTimersByTime(1_500);
    const page = decodeURIComponent(
      t.window.loadURL.mock.lastCall?.[0] as string
    );
    expect(page).toContain(
      "<h1>Han Dijit &lt;Oto> &amp; &quot;Servis&quot;</h1>"
    );
    expect(page).toContain(`<p>${PREPARING_TEXTS.title}</p>`);
    expect(page).toContain(`<p>${PREPARING_TEXTS.note}</p>`);
    expect(page.split("</style>")[1]).not.toMatch(/%|\d+ ?sn/u);
    expect(page).toContain("prefers-reduced-motion:reduce");
    expect(page).not.toContain("<script");
    expect(t.createWindow.mock.lastCall?.[0]).toMatchObject({
      backgroundColor: PREPARING_COLOURS.dark.surface,
    });
    t.finish();
  });

  test("should leave the opening alone when the window itself fails", async () => {
    const t = setUp();
    const opened = t.begin();
    copyBeforeMigration();
    t.createWindow.mockImplementationOnce(() => {
      throw new Error("no window");
    });
    vi.advanceTimersByTime(5_000);
    expect(t.onError).toHaveBeenCalledTimes(1);
    expect(t.createWindow).toHaveBeenCalledTimes(1);
    t.finish();
    await opened;
  });

  test("should report a page that does not load, not one closed while it loaded", async () => {
    for (const [isClosed, calls] of [
      [false, 1],
      [true, 0],
    ] as const) {
      const t = setUp();
      t.window.loadURL.mockRejectedValueOnce(new Error("load"));
      void t.begin();
      writeFileSync(join(backups, `${String(isClosed)}.db`), "");
      vi.advanceTimersByTime(1_500);
      if (isClosed) t.preparing.close();
      await vi.advanceTimersByTimeAsync(0);
      expect(t.onError).toHaveBeenCalledTimes(calls);
      t.finish();
      launchedAt = Date.now();
    }
  });

  test("should be drawn in ui's colours", () => {
    const css = readFileSync(
      join(
        import.meta.dirname,
        "../../node_modules/@handijitcom/ui/build/design/tokens.css"
      ),
      "utf8"
    );
    const names: Record<string, string> = {
      surface: "bg-surface",
      text: "text",
      "text-2": "text-2",
      border: "border",
      primary: "primary",
    };
    for (const theme of ["light", "dark"] as const) {
      const block = css.split(`\n[data-theme="${theme}"] {`)[1]?.split("}")[0];
      for (const [name, value] of Object.entries(PREPARING_COLOURS[theme]))
        expect(block).toContain(`--hd-${names[name] as string}: ${value};`);
    }
  });
});
