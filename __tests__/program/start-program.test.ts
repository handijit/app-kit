import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { beforeEach, describe, expect, test, vi } from "vitest";

const m = vi.hoisted(() => {
  const listeners = new Map<
    string,
    (event: { preventDefault: () => void }) => void
  >();
  const store = <T extends object>(value: T) => {
    let current = value;
    return {
      get: vi.fn(() => current),
      set: vi.fn(
        async (patch: Partial<T>) => (current = { ...current, ...patch })
      ),
    };
  };
  const order: string[] = [];
  return {
    listeners,
    store,
    order,
    shell: {
      openExternal: vi.fn<(url: string) => Promise<void>>(
        async () => undefined
      ),
    },
    app: {
      getApplicationNameForProtocol: vi.fn<(url: string) => string>(
        () => "WhatsApp"
      ),
      isPackaged: false,
      focus: vi.fn(),
      commandLine: { hasSwitch: vi.fn<(name: string) => boolean>(() => false) },
      getPath: vi.fn((name: string) =>
        name === "appData" ? "/AppData" : "/UserData"
      ),
      setPath: vi.fn(),
      getVersion: () => "1.2.3",
      quit: vi.fn(),
      on: vi.fn(
        (
          name: string,
          listener: (event: { preventDefault: () => void }) => void
        ) => listeners.set(name, listener)
      ),
    },
    dialog: {
      showOpenDialog: vi.fn(),
      showSaveDialog: vi.fn(),
      showMessageBox: vi.fn(async () => ({ response: 0 })),
    },
    autoUpdater: { on: vi.fn() },
    powerMonitor: { on: vi.fn() },
    frame: { value: null as unknown },
    created: [] as unknown[],
    utilityProcess: { fork: vi.fn() },
    registry: {
      list: vi.fn((): { id: string; name: string }[] => []),
      create: vi.fn(({ name }: { name: string }) => ({ id: "c1", name })),
      markOpened: vi.fn(),
      paths: vi.fn(() => ({
        folder: "/c1",
        backups: "/c1/backups",
        attachments: "/c1/attachments",
      })),
    },
    data: {
      request: vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] })),
      whenReady: vi.fn(async () => ({})),
      stop: vi.fn(async () => undefined),
    },
    spawn: { fork: vi.fn() },
    license: {
      start: vi.fn(async () => void order.push("license")),
      isWritable: vi.fn((): boolean => true),
      getState: vi.fn(() => ({ status: "active" })),
      require: vi.fn((): void => undefined),
    },
    scheduler: {
      register: vi.fn(),
      start: vi.fn(async () => undefined),
      stop: vi.fn(async () => undefined),
    },
    backup: {
      service: {
        directory: "/c1/backups",
        list: vi.fn(async () => []),
        inspect: vi.fn(async () => ({ missing: [] })),
        restore: vi.fn(async () => undefined),
        reset: vi.fn(async () => undefined),
      },
      job: { id: "transfer.backup.auto" },
      atClose: vi.fn(async () => null),
    },
    startResult: { value: "started" as "started" | null },
    tray: { dispose: vi.fn() },
    preparing: {
      during: vi.fn(async (opening: () => Promise<void>) => {
        order.push("opening");
        await opening();
      }),
      focus: vi.fn(),
      release: vi.fn(),
      close: vi.fn(() => void order.push("preparing closed")),
      hide: vi.fn(() => void order.push("preparing hidden")),
    },
  };
});

vi.mock("electron", () => ({
  app: m.app,
  autoUpdater: m.autoUpdater,
  powerMonitor: m.powerMonitor,
  session: { defaultSession: { clearStorageData: async () => undefined } },
  BrowserWindow: class {
    readonly options: unknown;
    constructor(options: unknown) {
      this.options = options;
    }
    loadURL = async () => undefined;
    destroy = () => undefined;
    webContents = {
      on: () => undefined,
      setWindowOpenHandler: () => undefined,
      print: (
        _options: unknown,
        done: (success: boolean, reason: string) => void
      ) => done(true, ""),
      printToPDF: async () => new Uint8Array([37]),
    };
  },
  dialog: m.dialog,
  nativeTheme: { shouldUseDarkColors: false },
  shell: m.shell,
  utilityProcess: m.utilityProcess,
}));
vi.mock("@handijitcom/data/node", async (original) => ({
  ...(await original<object>()),
  createCompanyRegistry: vi.fn(() => m.registry),
}));
vi.mock("@handijitcom/data/electron", () => ({
  createDataClient: vi.fn(
    (options: {
      spawn: () => unknown;
      init: unknown;
      logger: { warn: (message: string) => void };
    }) => {
      options.spawn();
      (m as { init?: unknown }).init = options.init;
      options.logger.warn("before the logger");
      return m.data;
    }
  ),
  forkDataProcess: m.spawn.fork,
}));
vi.mock("@handijitcom/electron/main", () => ({
  applyTestDataSwitch: vi.fn(),
  claimSingleInstance: vi.fn(() => true),
  createSecretStore: vi.fn(() => {
    const kept = new Map<string, string>();
    return {
      read: async (name: string) =>
        kept.has(name)
          ? { status: "found", value: kept.get(name) }
          : { status: "missing" },
      set: async (name: string, value: string) => void kept.set(name, value),
    };
  }),
  createSettingsStore: vi.fn(
    async ({ schema }: { schema: { parse: (value: unknown) => object } }) =>
      m.store(schema.parse({}))
  ),
  createTray: vi.fn(() => m.tray),
  createWindowState: vi.fn(
    async ({ store }: { store: { get: () => unknown } }) => ({
      bounds: () => ({ width: 1200, height: 800, kept: store.get() }),
      track: vi.fn(),
    })
  ),
  createSecureWindow: vi.fn(() => m.created.shift()),
  startApp: vi.fn(
    async (options: {
      handlers: (
        context: unknown
      ) => Record<string, (input?: unknown) => unknown>;
      beforeWindow: (context: unknown) => Promise<void>;
      afterWindow: (context: unknown) => Promise<void>;
    }) => {
      const context = {
        logger: { warn: vi.fn(), error: vi.fn() },
        policy: {},
        serialPort: "port",
        emitter: { send: vi.fn() },
        showWindow: vi.fn(() => "window"),
        beginEnding: vi.fn(() => void m.order.push("ending")),
        getWindow: vi.fn(() => m.frame.value),
        previewDocument: vi.fn((html: string) => `hd-doc://preview/${html}`),
      };
      (m as { handlers?: unknown }).handlers = options.handlers(context);
      (m as { context?: unknown }).context = context;
      if (m.startResult.value === null) return null;
      await options.beforeWindow(context);
      m.order.push("window");
      await options.afterWindow(context);
      return context;
    }
  ),
}));
vi.mock("@handijitcom/license/main", () => ({
  registerLicenseIpc: vi.fn(),
}));
vi.mock("@handijitcom/app-kit/main", () => ({
  createScheduler: vi.fn(
    (options: {
      store: { load: () => unknown; save: (next: unknown) => unknown };
      onError: (job: { id: string }, cause: unknown) => void;
    }) => {
      options.store.load();
      void options.store.save({});
      options.onError({ id: "j" }, new Error("x"));
      return m.scheduler;
    }
  ),
  bindSchedulerTray: vi.fn(),
}));
vi.mock("../../lib/program/preparing-window", async (original) => ({
  ...(await original<object>()),
  createPreparingWindow: vi.fn(() => m.preparing),
}));
vi.mock("../../lib/program/program-backup", () => ({
  createProgramBackup: vi.fn(
    (options: { onError: (cause: unknown) => void }) => {
      options.onError(new Error("backup"));
      return m.backup;
    }
  ),
}));

import { LicenseError } from "@handijitcom/license";
import { registerLicenseIpc } from "@handijitcom/license/main";
import {
  applyTestDataSwitch,
  claimSingleInstance,
  createTray,
  startApp,
} from "@handijitcom/electron/main";
import { createCompanyRegistry } from "@handijitcom/data/node";
import { bindSchedulerTray } from "@handijitcom/app-kit/main";
import { startProgram } from "@handijitcom/app-kit/program";
import {
  TEST_FAULTS_KEY,
  answerUnsavedWork,
  TEST_OPENED_LINKS_KEY,
  TEST_UNSAVED_KEY,
} from "../../lib/shared/program-test-faults";
import { createPreparingWindow } from "../../lib/program/preparing-window";
import { createProgramBackup } from "../../lib/program/program-backup";

const OPTIONS = {
  product: "ornek",
  name: "Han Dijit Ornek",
  paths: { renderer: "/r", preload: "/p.cjs", dataProcess: "/d.js" },
  channels: ["records:list"],
  writeChannels: ["records:save"],
  license: m.license as never,
};

type Handlers = Record<string, (input?: unknown, event?: unknown) => unknown>;
/** The program's window as main's listeners see it. */
const openFrame = (page = 1) => {
  const on = new Map<string, (event: { preventDefault: () => void }) => void>();
  const preventDefault = vi.fn();
  const window = {
    on: (name: string, listener: never) => on.set(name, listener),
    webContents: {
      id: page,
      on: (name: string, listener: never) => on.set(name, listener),
    },
    once: (name: string, listener: never) => on.set(`once ${name}`, listener),
    isFocused: vi.fn(() => false),
    isMinimized: () => false,
    show: vi.fn(),
    focus: vi.fn(),
    // Closing asks the listeners again, as Electron does.
    close: vi.fn(() => on.get("close")?.({ preventDefault })),
  };
  (
    m.listeners.get("browser-window-created") as unknown as (
      event: unknown,
      window: unknown
    ) => void
  )({}, window);
  return {
    window,
    preventDefault,
    emit: (name: string) => on.get(name)?.({ preventDefault }),
  };
};
/** A page's call as main hears it: from the program's own window unless said. */
const from = (id: number) => ({ sender: { id } });
const reportUnsaved = (isUnsaved: boolean, page = 1): unknown =>
  handlers()["program:unsaved"]?.({ isUnsaved }, from(page));

const handlers = (): Handlers =>
  Object.fromEntries(
    Object.entries((m as unknown as { handlers: Handlers }).handlers).map(
      ([name, handler]) => [
        name,
        (input?: unknown, event: unknown = from(1)) => handler(input, event),
      ]
    )
  );

beforeEach(() => {
  m.startResult.value = "started";
  m.order.length = 0;
  m.listeners.clear();
  m.app.isPackaged = false;
  m.registry.list.mockReturnValue([]);
  m.license.isWritable.mockReturnValue(true);
});

/** The data client as `startProgram` gives it on: held during an erasure (8.16). */
const HELD_DATA = expect.objectContaining({
  request: expect.any(Function),
  whenReady: m.data.whenReady,
});

describe("startProgram", () => {
  test("should write a page's failed operation and its cause to the log", async () => {
    await startProgram(OPTIONS);
    m.data.request.mockRejectedValueOnce(new TypeError("x is not a function"));
    await expect(
      handlers()["program:invoke"]?.({ channel: "records:list", input: {} })
    ).rejects.toThrow("x is not a function");
    const { logger } = (
      m as unknown as { context: { logger: { error: unknown } } }
    ).context;
    expect(logger.error).toHaveBeenCalledWith("An operation failed", {
      operation: "records:list",
      cause: "TypeError: x is not a function",
    });
  });

  test("should open the company, the data process, the licence, the backup and the window", async () => {
    const setup = vi.fn(async () => undefined);
    const updater = vi.fn();
    const jobs = vi.fn(() => [{ id: "own" }] as never);
    const program = await startProgram({
      ...OPTIONS,
      trayIcon: "/tray.png",
      testHooks: true,
      setup,
      updater,
      jobs,
      backupAttachments: (folder) => ({ directory: folder }),
    });
    expect(applyTestDataSwitch).toHaveBeenCalledWith(true);
    expect(m.app.setPath).toHaveBeenCalledWith(
      "userData",
      "/AppData/Han Dijit Ornek (geliştirme)"
    );
    expect(m.registry.create).toHaveBeenCalledWith({ name: "Firmam" });
    expect(m.spawn.fork).toHaveBeenCalledWith(m.utilityProcess, "/d.js", {
      serviceName: "Han Dijit Ornek veri",
    });
    expect(createProgramBackup).toHaveBeenCalledWith(
      expect.objectContaining({
        directory: "/c1/backups",
        attachments: { directory: "/c1/attachments" },
      })
    );
    expect(m.scheduler.register).toHaveBeenCalledWith(m.backup.job);
    expect(m.scheduler.register).toHaveBeenCalledWith({ id: "own" });
    expect(setup).toHaveBeenCalledWith(m.data);
    expect(createTray).toHaveBeenCalled();
    expect(bindSchedulerTray).toHaveBeenCalled();
    const trayOptions = vi.mocked(createTray).mock.lastCall?.[0] as {
      onOpen: () => void;
    };
    trayOptions.onOpen();
    expect(updater).toHaveBeenCalled();
    expect(program?.context).toBe((m as { context?: unknown }).context);
    expect(program).toMatchObject({
      data: HELD_DATA,
      backup: m.backup.service,
    });
    expect(await handlers()["program:info"]?.()).toEqual({
      name: "Han Dijit Ornek",
      product: "ornek",
      version: "1.2.3",
    });
    expect(handlers()["program:trial"]).toBeUndefined();
    expect(handlers()["program:restart"]).toBeUndefined();
    expect(
      Object.keys(handlers()).some((name) => name.startsWith("auth:"))
    ).toBe(false);
    expect(await handlers()["backup:list"]?.()).toEqual([]);
    // 4.0: no feature switches; main has no channel for them.
    expect(handlers()["program:features"]).toBeUndefined();
    // The printout's preview: main's one-time address, framed under the document's policy.
    expect(await handlers()["document:preview"]?.({ html: "x" })).toEqual({
      url: "hd-doc://preview/x",
    });
    expect(await handlers()["program:seen"]?.()).toEqual([]);
    expect(await handlers()["backup:settings"]?.()).toMatchObject({
      autoEnabled: true,
    });
    m.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: true,
      filePaths: [],
    });
    expect(await handlers()["backup:restore"]?.({})).toEqual({
      restored: false,
    });
    expect(m.dialog.showOpenDialog.mock.lastCall?.[0]).toBe("window");
  });

  test("should open plain data under the window of a long schema change, closed by its own", async () => {
    await startProgram(OPTIONS);
    expect(m.order).toEqual([
      "opening",
      "window",
      "preparing closed",
      "license",
    ]);
    const given = vi.mocked(createPreparingWindow).mock.lastCall?.[0];
    expect(given).toMatchObject({
      name: "Han Dijit Ornek",
      backups: "/c1/backups",
    });
    expect(given?.isDark()).toBe(false);
    expect(given?.createWindow({ title: "x" })).toMatchObject({
      options: { title: "x" },
    });
    const platform = vi.spyOn(process, "platform", "get");
    platform.mockReturnValue("win32");
    given?.takeFocus();
    expect(m.app.focus).not.toHaveBeenCalled();
    platform.mockReturnValue("darwin");
    given?.takeFocus();
    expect(m.app.focus).toHaveBeenCalledWith({ steal: true });
    platform.mockRestore();
    // Opened again meanwhile, that window comes to the front; the computer going off closes it.
    expect(m.app.on).toHaveBeenCalledWith("second-instance", m.preparing.focus);
    const shutdown = m.powerMonitor.on.mock.lastCall as unknown as [
      string,
      () => void,
    ];
    expect(shutdown[0]).toBe("shutdown");
    shutdown[1]();
    expect(m.preparing.release).toHaveBeenCalledTimes(1);
  });

  test("should hide the window of a schema change, not close it, when the start fails", async () => {
    m.preparing.during.mockRejectedValueOnce(new Error("start"));
    await expect(startProgram(OPTIONS)).rejects.toThrow("start");
    expect(m.order).toEqual(["preparing hidden"]);
    // Without that window the failure is the same.
    vi.mocked(applyTestDataSwitch).mockReturnValueOnce(true);
    vi.mocked(startApp).mockRejectedValueOnce(new Error("test"));
    await expect(startProgram(OPTIONS)).rejects.toThrow("test");
  });

  test("should show a test only the program's own window, unless it asks for the other", async () => {
    vi.mocked(createPreparingWindow).mockClear();
    vi.mocked(applyTestDataSwitch).mockReturnValueOnce(true);
    await startProgram(OPTIONS);
    expect(createPreparingWindow).not.toHaveBeenCalled();
    expect(m.order).toEqual(["window", "license"]);
    vi.mocked(applyTestDataSwitch).mockReturnValueOnce(true);
    m.app.commandLine.hasSwitch.mockReturnValueOnce(true);
    await startProgram(OPTIONS);
    expect(createPreparingWindow).toHaveBeenCalledTimes(1);
    expect(m.app.commandLine.hasSwitch).toHaveBeenLastCalledWith(
      "handijit-preparing-window"
    );
  });

  test("should register the license's channels before the window and start it after", async () => {
    const context = await startProgram(OPTIONS);
    expect(context).not.toBeNull();
    expect(m.order.slice(-3)).toEqual([
      "window",
      "preparing closed",
      "license",
    ]);
    expect(vi.mocked(registerLicenseIpc)).toHaveBeenLastCalledWith({
      license: m.license,
      policy: {},
    });
  });

  test("should refuse a write while the license is read-only, and let reads through", async () => {
    await startProgram({
      ...OPTIONS,
      channels: ["records:list", "records:save"],
    });
    m.data.request.mockClear();
    m.license.isWritable.mockReturnValue(false);
    m.license.require.mockImplementationOnce(() => {
      throw new LicenseError("READ_ONLY", "Lisans geçerli değil.", {
        details: { reason: "expired" },
      });
    });
    expect(
      await handlers()["program:invoke"]?.({
        channel: "records:save",
        input: {},
      })
    ).toEqual({
      ok: false,
      code: "READ_ONLY",
      message: "Lisans geçerli değil.",
      fields: [],
      details: { reason: "expired" },
    });
    expect(m.data.request).not.toHaveBeenCalled();
    expect(
      await handlers()["program:invoke"]?.({
        channel: "records:list",
        input: {},
      })
    ).toEqual({ ok: true, value: [] });
  });

  test("should answer the outputs itself, with the engine's names and photos, unless the engine brings its own", async () => {
    const titleOf = vi.fn(() => "Fatura");
    const outputs = vi.fn(() => ({ titleOf }));
    await startProgram({ ...OPTIONS, outputs });
    expect(outputs).toHaveBeenCalledWith(
      expect.objectContaining({ data: HELD_DATA })
    );
    m.data.request.mockResolvedValueOnce({
      ok: true,
      value: { html: "x", paper: "a4", widthMm: 210, heightMm: 297 },
    });
    expect(
      await handlers()["outputs:render"]?.({
        items: [{ output: "invoice", record: "r" }],
      })
    ).toMatchObject({ document: { title: "Fatura" } });
    m.data.request.mockResolvedValueOnce({ ok: true, value: [] });
    m.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: join(tmpdir(), "app-kit-yok", "klasor", "a.xlsx"),
    });
    // The write reaches the disk: a folder that is not there is the user's sentence.
    expect(await handlers()["transfer:export-excel"]?.({})).toMatchObject({
      fileName: null,
      error: expect.stringContaining("Dosya kaydedilemedi."),
    });
    expect(m.dialog.showSaveDialog.mock.lastCall?.[0]).toBe("window");

    const own = vi.fn(() => "own");
    await startProgram({
      ...OPTIONS,
      extension: {
        contract: { invoke: {}, events: {} },
        handlers: () => ({ "outputs:excel": own }) as never,
      },
    });
    expect(await handlers()["outputs:excel"]?.()).toBe("own");
  });

  test("should wait for the scheduler, the backup and the data process at quit", async () => {
    await startProgram(OPTIONS);
    const preventDefault = vi.fn();
    m.backup.atClose.mockClear();
    m.app.quit.mockClear();
    m.listeners.get("before-quit")?.({ preventDefault });
    // Guard: electron quits again once its log is written; the program ended there, before its
    // backup at close was whole.
    m.listeners.get("before-quit")?.({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    expect(m.backup.atClose).toHaveBeenCalledTimes(1);
    m.listeners.get("before-quit")?.({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(2);
    expect(m.scheduler.stop).toHaveBeenCalled();
    expect(m.backup.atClose).toHaveBeenCalled();
    expect(m.data.stop).toHaveBeenCalled();
  });

  test("8.27.2: a program opened again while it ends finishes its backup first", async () => {
    await startProgram(OPTIONS);
    m.order.length = 0;
    m.backup.atClose.mockImplementationOnce(async () => {
      m.order.push("backup");
      return null;
    });
    m.app.quit.mockClear();
    // Unsaved work may still keep the program: until it is left, nothing is ending.
    await reportUnsaved(true);
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await new Promise((resolve) => setImmediate(resolve));
    expect(m.order).toEqual([]);
    await reportUnsaved(false);
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    expect(m.order).toEqual(["ending", "backup"]);
  });

  test("should open an encrypted file only once its code is on paper (7.5)", async () => {
    const setup = vi.fn(async () => undefined);
    const extension = vi.fn(() => ({}));
    m.scheduler.start.mockClear();
    m.data.request.mockClear();
    await startProgram({
      ...OPTIONS,
      setup,
      encryption: { databaseFile: "veri.db" },
      extension: {
        contract: { invoke: {}, events: {} },
        handlers: extension as never,
      },
    });
    // Its own window is there first: no other one comes for it.
    expect(m.order).toEqual(["window", "preparing closed", "license"]);
    expect(setup).not.toHaveBeenCalled();
    expect(m.scheduler.start).not.toHaveBeenCalled();
    // Quitting on the code's screen: nothing is open, so nothing is backed up or waited for.
    m.backup.atClose.mockClear();
    m.app.quit.mockClear();
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    expect(m.backup.atClose).not.toHaveBeenCalled();

    const { recoveryCode } = (await handlers()["encryption:state"]?.()) as {
      recoveryCode: string;
    };
    const confirm = (code: string): unknown =>
      handlers()["encryption:confirm-code"]?.({ typed: code.slice(-9) });
    expect(await confirm(recoveryCode)).toMatchObject({
      state: { status: "ready" },
    });
    expect(setup).toHaveBeenCalledWith(m.data);
    expect(m.scheduler.start).toHaveBeenCalledTimes(1);
    const given = vi.mocked(createProgramBackup).mock.lastCall?.[0] as {
      dataKey: () => Promise<{ key: Uint8Array }>;
    };
    const { key } = await given.dataKey();
    const { init } = m as unknown as { init: () => Promise<object> };
    expect(await init()).toMatchObject({
      type: "init",
      dataDirectory: "/c1",
      dataKey: { key },
    });
    const [extended] = extension.mock.lastCall as unknown as [
      { dataKey: () => Promise<unknown> },
    ];
    expect(await extended.dataKey()).toMatchObject({ key });

    // The renewed envelope goes to the open file; a file that did not open again is left.
    const renew = async (): Promise<void> => {
      const { recoveryCode: next } = (await handlers()[
        "encryption:renew-code"
      ]?.()) as {
        recoveryCode: string;
      };
      expect(await confirm(next)).toMatchObject({ error: null });
    };
    await renew();
    expect(m.data.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "init", dataKey: expect.anything() })
    );
    m.data.stop.mockClear();
    m.data.request.mockRejectedValueOnce(new Error("exit"));
    await renew();
    expect(m.data.stop).toHaveBeenCalledTimes(1);

    const areUnknown = async (): Promise<unknown> =>
      handlers()["backup:restore"]?.({ fileName: "a.zip" });
    m.data.request.mockResolvedValueOnce({ health: "ok" });
    expect(await areUnknown()).toMatchObject({ areDisposalsUnknown: false });
    m.data.request.mockRejectedValueOnce(new Error("exit"));
    expect(await areUnknown()).toMatchObject({ areDisposalsUnknown: true });
  });

  test("should run the extension's last step at the quit and go on when it fails (7.5)", async () => {
    const atQuit = vi.fn(async () => {
      throw new Error("open elsewhere");
    });
    m.app.quit.mockClear();
    m.backup.atClose.mockClear();
    await startProgram({
      ...OPTIONS,
      extension: {
        contract: { invoke: {}, events: {} },
        handlers: () => ({}) as never,
        atQuit,
      },
    });
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    expect(atQuit).toHaveBeenCalledTimes(1);
    expect(m.backup.atClose).toHaveBeenCalledTimes(1);
  });

  test("should show the program's own screen when its file does not open, and go on after a restore (7.6)", async () => {
    const setup = vi.fn(async () => undefined);
    const damaged = Object.assign(new Error("x"), { code: "DATA_CORRUPT" });
    m.scheduler.start.mockClear();
    m.data.request.mockRejectedValueOnce(damaged);
    expect(await startProgram({ ...OPTIONS, setup })).not.toBeNull();
    expect(m.order.slice(-3)).toEqual([
      "window",
      "preparing closed",
      "license",
    ]);
    expect(await handlers()["encryption:state"]?.()).toMatchObject({
      status: "failed",
      reason: "damaged",
    });
    expect(m.scheduler.start).not.toHaveBeenCalled();
    // A backup's folder is the company's even when the program names none.
    expect(createProgramBackup).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attachments: { directory: "/c1/attachments" },
      })
    );
    const restore = () => handlers()["backup:restore"]?.({ fileName: "a.zip" });
    expect(await restore()).toEqual({ restored: true });
    expect(setup).not.toHaveBeenCalled();
    expect(await handlers()["encryption:retry"]?.()).toEqual({ status: "off" });
    expect(setup).toHaveBeenCalledTimes(1);
    expect(m.scheduler.start).toHaveBeenCalledTimes(1);
    // Restored while open: another computer's data gets what a start gives it, and a fault of
    // that does not undo the restore.
    expect(await restore()).toEqual({ restored: true });
    expect(setup).toHaveBeenCalledTimes(2);
    setup.mockRejectedValueOnce(new Error("x"));
    expect(await restore()).toEqual({ restored: true });
    // Empty data only in place of a damaged file.
    m.data.request.mockResolvedValueOnce({ health: "ok" });
    expect(await handlers()["backup:start-over"]?.()).toEqual({
      started: false,
    });
    m.data.request.mockResolvedValueOnce({ health: "corrupt" });
    expect(await handlers()["backup:start-over"]?.()).toEqual({
      started: true,
    });
  });

  test("should back nothing up at the quit of a program that never opened (7.6)", async () => {
    m.data.request.mockRejectedValueOnce(new Error("x"));
    m.backup.atClose.mockClear();
    m.app.quit.mockClear();
    await startProgram(OPTIONS);
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    expect(m.backup.atClose).not.toHaveBeenCalled();
  });

  test("should ask before the quit drops unsaved work, ahead of the backup at close (8.1)", async () => {
    m.app.quit.mockClear();
    m.backup.atClose.mockClear();
    m.dialog.showMessageBox.mockClear();
    await startProgram(OPTIONS);
    const quit = (): void =>
      m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    expect(await reportUnsaved(true)).toBeNull();
    quit();
    // Electron asks again once its log is written: the question on screen is the one.
    quit();
    await vi.waitFor(() =>
      expect(m.dialog.showMessageBox).toHaveBeenCalledTimes(1)
    );
    expect(m.dialog.showMessageBox).toHaveBeenLastCalledWith(
      "window",
      expect.objectContaining({
        buttons: ["Programda kal", "Sil ve kapat"],
        cancelId: 0,
      })
    );
    await new Promise((resolve) => setImmediate(resolve));
    expect(m.app.quit).not.toHaveBeenCalled();
    expect(m.backup.atClose).not.toHaveBeenCalled();
    m.dialog.showMessageBox.mockResolvedValueOnce({ response: 1 });
    quit();
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalledTimes(1));
    quit();
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalledTimes(2));
    expect(m.backup.atClose).toHaveBeenCalledTimes(1);
    expect(m.dialog.showMessageBox).toHaveBeenCalledTimes(2);
  });

  test("should ask before its window's close drops unsaved work, and nobody else's (8.1)", async () => {
    m.dialog.showMessageBox.mockClear();
    await startProgram(OPTIONS);
    const frame = openFrame();
    const printout = openFrame(2);
    m.frame.value = frame.window;
    reportUnsaved(true);
    printout.window.close();
    printout.emit("render-process-gone");
    expect(printout.preventDefault).not.toHaveBeenCalled();
    frame.window.close();
    expect(frame.preventDefault).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(m.dialog.showMessageBox).toHaveBeenCalledTimes(1)
    );
    await new Promise((resolve) => setImmediate(resolve));
    expect(frame.window.close).toHaveBeenCalledTimes(1);
    m.dialog.showMessageBox.mockResolvedValueOnce({ response: 1 });
    frame.window.close();
    await vi.waitFor(() => expect(frame.window.close).toHaveBeenCalledTimes(3));
    expect(frame.preventDefault).toHaveBeenCalledTimes(2);
    // The page's own refusal never holds the window: main has asked.
    frame.emit("will-prevent-unload");
    expect(frame.preventDefault).toHaveBeenCalledTimes(3);
    // A page that is gone holds nothing.
    reportUnsaved(true);
    frame.emit("render-process-gone");
    frame.window.close();
    expect(m.dialog.showMessageBox).toHaveBeenCalledTimes(2);
  });

  test("should not hold an update's installer or a shutdown with a question (8.1)", async () => {
    m.dialog.showMessageBox.mockClear();
    for (const [source, event] of [
      [m.autoUpdater, "before-quit-for-update"],
      [m.powerMonitor, "shutdown"],
    ] as const) {
      m.app.quit.mockClear();
      await startProgram(OPTIONS);
      reportUnsaved(true);
      const [, release] = source.on.mock.lastCall as [string, () => void];
      expect(source.on).toHaveBeenLastCalledWith(event, release);
      release();
      m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
      await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    }
    expect(m.dialog.showMessageBox).not.toHaveBeenCalled();
  });

  test("should close a test build without a dialog, unless its test answers (8.1)", async () => {
    vi.mocked(applyTestDataSwitch).mockReturnValueOnce("/test" as never);
    m.dialog.showMessageBox.mockClear();
    m.app.quit.mockClear();
    await startProgram({ ...OPTIONS, testHooks: true });
    const host = globalThis as Record<string, unknown>;
    const app = {
      evaluate: async <R, A>(
        run: (electron: unknown, arg: A) => R | Promise<R>,
        arg: A
      ): Promise<R> => run({}, arg),
    };
    const quit = async (): Promise<void> => {
      m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
      await new Promise((resolve) => setImmediate(resolve));
    };
    reportUnsaved(true);
    await answerUnsavedWork(app, "stay");
    await quit();
    expect(m.app.quit).not.toHaveBeenCalled();
    await answerUnsavedWork(app, "ask");
    await quit();
    expect(m.dialog.showMessageBox).toHaveBeenCalledTimes(1);
    delete host[TEST_UNSAVED_KEY];
    await quit();
    expect(m.app.quit).toHaveBeenCalledTimes(1);
  });

  test("should quit even when closing fails", async () => {
    m.data.stop.mockRejectedValueOnce(new Error("busy"));
    m.app.quit.mockClear();
    await startProgram(OPTIONS);
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
  });

  test("should keep the packaged folder and the existing company, without tray", async () => {
    m.app.isPackaged = true;
    m.app.setPath.mockClear();
    m.registry.list.mockReturnValue([{ id: "c0", name: "Eski" }]);
    m.registry.create.mockClear();
    m.data.request.mockResolvedValueOnce(undefined);
    vi.mocked(createTray).mockClear();
    await startProgram({
      ...OPTIONS,
      firstCompanyName: "X",
      timeZone: "UTC",
    });
    expect(m.app.setPath).not.toHaveBeenCalled();
    expect(m.registry.create).not.toHaveBeenCalled();
    expect(m.data.request).toHaveBeenCalledWith({
      type: "op",
      channel: "core.company.ensure",
      input: { id: "c0", name: "Eski" },
      actorId: null,
    });
    expect(createTray).not.toHaveBeenCalled();
    expect(applyTestDataSwitch).toHaveBeenLastCalledWith(false);
  });

  test("should put the test faults in front of the data channels when a test moved the data", async () => {
    vi.mocked(applyTestDataSwitch).mockReturnValueOnce(true);
    await startProgram({ ...OPTIONS, testHooks: true });
    const board = (globalThis as Record<string, unknown>)[TEST_FAULTS_KEY] as {
      set: (channel: string, fault: string | null) => void;
    };
    board.set("records:list", "fail");
    await expect(
      handlers()["program:invoke"]?.({ channel: "records:list", input: {} })
    ).rejects.toThrow("Test arızası: records:list");
    board.set("records:list", null);
    delete (globalThis as Record<string, unknown>)[TEST_FAULTS_KEY];
    // A test build hands WhatsApp's link to nobody: it is kept for the test to read.
    m.shell.openExternal.mockClear();
    expect(
      await handlers()["external:whatsapp"]?.({
        phone: "0532 123 45 67",
        text: "Aracınız hazır.",
      })
    ).toEqual({ opened: "app", error: null });
    expect(m.shell.openExternal).not.toHaveBeenCalled();
    expect(
      (globalThis as Record<string, unknown>)[TEST_OPENED_LINKS_KEY]
    ).toEqual([
      `whatsapp://send?phone=905321234567&text=${encodeURIComponent("Aracınız hazır.")}`,
    ]);
    delete (globalThis as Record<string, unknown>)[TEST_OPENED_LINKS_KEY];
  });

  test("should open WhatsApp's application with the ready text, or wa.me without it", async () => {
    await startProgram(OPTIONS);
    m.shell.openExternal.mockClear();
    const message = { phone: "+90 532 123 45 67", text: "Randevunuz yarın." };
    expect(await handlers()["external:whatsapp"]?.(message)).toEqual({
      opened: "app",
      error: null,
    });
    expect(m.app.getApplicationNameForProtocol).toHaveBeenCalledWith(
      "whatsapp://"
    );
    expect(m.shell.openExternal).toHaveBeenLastCalledWith(
      `whatsapp://send?phone=905321234567&text=${encodeURIComponent("Randevunuz yarın.")}`
    );
    m.app.getApplicationNameForProtocol.mockReturnValueOnce("");
    expect(await handlers()["external:whatsapp"]?.(message)).toEqual({
      opened: "web",
      error: null,
    });
    expect(m.shell.openExternal).toHaveBeenLastCalledWith(
      `https://wa.me/905321234567?text=${encodeURIComponent("Randevunuz yarın.")}`
    );
  });

  test("should answer null when another instance runs", async () => {
    m.startResult.value = null;
    expect(await startProgram(OPTIONS)).toBeNull();
  });

  test("8.27.2: a second launch leaves the data folder alone, whatever it finds there", async () => {
    vi.mocked(claimSingleInstance).mockReturnValueOnce(false);
    expect(await startProgram(OPTIONS)).toBeNull();
    // Its own folder is known by then, and nothing else has begun.
    expect(m.app.setPath).toHaveBeenCalledBefore(
      vi.mocked(claimSingleInstance)
    );
    expect(createCompanyRegistry).not.toHaveBeenCalled();
    expect(m.spawn.fork).not.toHaveBeenCalled();
    expect(startApp).not.toHaveBeenCalled();
  });
});

describe("startProgram's further windows (8.14)", () => {
  type Open = (options: {
    id: string;
    path: string;
    title: string;
  }) => Promise<unknown>;
  const KITCHEN = { id: "kitchen", path: "/mutfak", title: "Mutfak ekranı" };
  /** The program with its own window open, and a way to open further ones. */
  const start = async (options: object = {}) => {
    let openWindow: Open = async () => null;
    await startProgram({
      ...OPTIONS,
      channels: ["records:list", "records:save"],
      writeChannels: ["records:save", "kitchen:print"],
      extension: {
        contract: { invoke: {}, events: {} },
        handlers: (context) => {
          ({ openWindow } = context as unknown as { openWindow: Open });
          return { "kitchen:print": () => null } as never;
        },
      },
      ...options,
    });
    const own = openFrame(1);
    m.frame.value = own.window;
    const further = async (page: number, id = "kitchen") => {
      const made = openFrame(page);
      m.created.push(made.window);
      await openWindow({ ...KITCHEN, id });
      return made;
    };
    const { emitter } = (
      m as unknown as {
        context: { emitter: { send: ReturnType<typeof vi.fn> } };
      }
    ).context;
    return {
      own,
      further,
      open: (path: object) => openWindow({ ...KITCHEN, ...path }),
      send: emitter.send,
    };
  };
  const invoke = (channel: string, page: number) =>
    handlers()["program:invoke"]?.({ channel, input: {} }, from(page));
  const told = (
    send: ReturnType<typeof vi.fn>,
    event = "program:changed"
  ): unknown[] =>
    send.mock.calls
      .filter(([, name]) => name === event)
      .map(([target]) => (target as { id: number }).id);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

  test("should tell the other windows of a page's write, once for a row of them, and never of a read or a refusal", async () => {
    const { further, send } = await start();
    await invoke("records:save", 1);
    await pause();
    // The page that wrote hears that it has, for what its shell shows (8.34).
    expect(told(send)).toEqual([]);
    expect(told(send, "program:wrote")).toEqual([1]);
    send.mockClear();
    await further(7);
    await further(8, "bar");
    await invoke("records:list", 1);
    m.data.request.mockResolvedValueOnce({ ok: false, message: "Olmaz." });
    await invoke("records:save", 1);
    await pause();
    expect(send).not.toHaveBeenCalled();
    await Promise.all([1, 2, 3].map(() => invoke("records:save", 1)));
    await pause();
    expect(told(send)).toEqual([7, 8]);
    expect(told(send, "program:wrote")).toEqual([1]);
    expect(send).toHaveBeenLastCalledWith(
      expect.anything(),
      "program:changed",
      null
    );
    send.mockClear();
    // The kitchen's own write, over an extension's channel, reaches the program's window too.
    await handlers()["kitchen:print"]?.({}, from(7));
    await pause();
    expect(told(send)).toEqual([1, 8]);
    send.mockClear();
    m.frame.value = null;
    await handlers()["backup:restore"]?.({ fileName: "a.zip" }, from(7));
    await pause();
    expect(told(send)).toEqual([8]);
  });

  test("should refuse the further window's writes with the license, as the program's own", async () => {
    const { further } = await start();
    await further(7);
    m.license.isWritable.mockReturnValue(false);
    m.license.require.mockImplementationOnce(() => {
      throw new LicenseError("READ_ONLY", "Lisans geçerli değil.");
    });
    expect(await invoke("records:save", 7)).toMatchObject({
      code: "READ_ONLY",
    });
  });

  test("should open none while the license or the recovery code is still asked for", async () => {
    const plain = await start();
    m.license.getState.mockReturnValueOnce({ status: "activation-required" });
    expect(await plain.open({})).toBeNull();
    const locked = await start({ encryption: { databaseFile: "veri.db" } });
    expect(await locked.open({})).toBeNull();
  });

  test("should close them with the program's own window, which asks about their work too", async () => {
    m.dialog.showMessageBox.mockClear();
    const { own, further } = await start();
    const kitchen = await further(7);
    reportUnsaved(true, 7);
    m.dialog.showMessageBox.mockResolvedValueOnce({ response: 1 });
    own.window.close();
    expect(own.preventDefault).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(own.window.close).toHaveBeenCalledTimes(2));
    expect(own.preventDefault).toHaveBeenCalledTimes(1);
    own.emit("closed");
    expect(kitchen.window.close).toHaveBeenCalledTimes(1);
    expect(kitchen.preventDefault).not.toHaveBeenCalled();
  });

  test("should ask over the window that closes, about its own work only", async () => {
    m.dialog.showMessageBox.mockClear();
    const { own, further } = await start();
    const kitchen = await further(7);
    reportUnsaved(true, 1);
    kitchen.window.close();
    expect(m.dialog.showMessageBox).not.toHaveBeenCalled();
    reportUnsaved(true, 7);
    kitchen.window.close();
    await vi.waitFor(() =>
      expect(m.dialog.showMessageBox).toHaveBeenLastCalledWith(
        kitchen.window,
        expect.anything()
      )
    );
    // Closed: its work is gone with it, the program's own window stays as it was.
    kitchen.emit("closed");
    expect(own.window.close).not.toHaveBeenCalled();
  });

  test("should show a dialog over the window it was asked in", async () => {
    const { further } = await start();
    const kitchen = await further(7);
    m.dialog.showOpenDialog.mockResolvedValue({
      canceled: true,
      filePaths: [],
    });
    await handlers()["backup:restore"]?.({}, from(7));
    expect(m.dialog.showOpenDialog.mock.lastCall?.[0]).toBe("window");
    kitchen.window.isFocused.mockReturnValue(true);
    await handlers()["backup:restore"]?.({}, from(7));
    expect(m.dialog.showOpenDialog.mock.lastCall?.[0]).toBe(kitchen.window);
  });
});

describe("startProgram's text size and erasure (8.16)", () => {
  test("every page follows the size, and a first start's settings come back", async () => {
    const erase = vi.fn(
      async (_accepted: boolean, wipe: () => Promise<void>) => {
        await wipe();
        return [];
      }
    );
    Object.assign(m.backup, { erase });
    const folder = mkdtempSync(join(tmpdir(), "hd-start-"));
    m.registry.paths.mockReturnValueOnce({
      folder,
      backups: join(folder, "backups"),
      attachments: join(folder, "attachments"),
    });
    m.data.request.mockResolvedValue({ health: "ok" });
    await startProgram(OPTIONS);
    const { window, emit } = openFrame();
    const setZoomFactor = vi.fn();
    Object.assign(window, { isDestroyed: () => false });
    Object.assign(window.webContents, {
      getURL: () => "hd-app://app/",
      setZoomFactor,
    });
    (
      m as unknown as { context: { policy: Record<string, unknown> } }
    ).context.policy["isTrustedAppUrl"] = () => true;
    emit("did-navigate");
    expect(setZoomFactor).toHaveBeenLastCalledWith(1);
    await handlers()["program:set-text-size"]?.({ size: "small" });
    expect(setZoomFactor).toHaveBeenLastCalledWith(0.9);
    await handlers()["program:mark-seen"]?.({ key: "first-run" });
    await handlers()["backup:save-settings"]?.({ autoEnabled: false });

    m.license.isWritable.mockReturnValueOnce(false);
    m.license.require.mockImplementationOnce(() => {
      throw new LicenseError("READ_ONLY", "Lisans bitti.");
    });
    expect(await handlers()["backup:erase-all"]?.({})).toMatchObject({
      erased: false,
    });
    expect(erase).not.toHaveBeenCalled();

    expect(await handlers()["backup:erase-all"]?.({})).toEqual({
      erased: true,
    });
    expect(setZoomFactor).toHaveBeenLastCalledWith(1);
    expect(await handlers()["program:text-size"]?.()).toBe("normal");
    expect(await handlers()["program:seen"]?.()).toEqual([]);
    expect(await handlers()["backup:settings"]?.()).toMatchObject({
      autoEnabled: true,
    });
    emit("closed");
    m.data.request.mockResolvedValue({ ok: true, value: [] });
  });
});

describe("startProgram's extension", () => {
  test("should merge the extension's contract and handlers, with what they reach", async () => {
    const { startApp } = await import("@handijitcom/electron/main");
    const seen: unknown[] = [];
    await startProgram({
      ...OPTIONS,
      writeChannels: ["records:save", "outputs:print"],
      extension: {
        contract: {
          invoke: { "outputs:print": {} },
          events: { "outputs:done": {} as never },
        },
        handlers: (context) => {
          seen.push(context);
          return { "outputs:print": () => context.window() } as never;
        },
      },
    });
    const options = vi.mocked(startApp).mock.lastCall?.[0] as unknown as {
      contract: {
        invoke: Record<string, unknown>;
        events: Record<string, unknown>;
      };
      documentPreviews: boolean;
      serialPort: boolean;
    };
    expect(options.documentPreviews).toBe(true);
    // No device unless the program asks for its one port; what startApp gives reaches the extension.
    expect(options.serialPort).toBe(false);
    expect(seen[0]).toMatchObject({ serialPort: "port" });
    // No program scheme: nothing on handijit.com sends the browser back to a program.
    expect(options).not.toHaveProperty("deepLink");
    expect(Object.keys(options.contract.invoke)).toContain("outputs:print");
    expect(Object.keys(options.contract.invoke)).toContain("program:invoke");
    expect(Object.keys(options.contract.events)).toContain("outputs:done");
    expect(seen[0]).toMatchObject({
      data: HELD_DATA,
      dialog: m.dialog,
      folders: {
        folder: "/c1",
        attachments: "/c1/attachments",
        backups: "/c1/backups",
      },
    });
    expect(await handlers()["outputs:print"]?.()).toBe("window");
    const { guard } = seen[0] as {
      guard: { check: (channel: string) => unknown };
    };
    expect(guard.check("outputs:print")).toBeNull();
    m.license.isWritable.mockReturnValue(false);
    m.license.require.mockImplementationOnce(() => {
      throw new LicenseError("READ_ONLY", "Lisans geçerli değil.");
    });
    expect(guard.check("outputs:print")).toMatchObject({ code: "READ_ONLY" });
  });
});

test("startProgram asks for the serial port only when the program does", async () => {
  const { startApp } = await import("@handijitcom/electron/main");
  await startProgram({ ...OPTIONS, serialPort: true });
  expect(vi.mocked(startApp).mock.lastCall?.[0]).toMatchObject({
    serialPort: true,
  });
});

describe("startProgram's document channels", () => {
  test("should print and save through a hidden window, into the documents folder", async () => {
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    await startProgram(OPTIONS);
    const document = {
      html: "<p>Fiş</p>",
      title: "Fiş",
      widthMm: 80,
      heightMm: 100,
    };
    expect(await handlers()["document:print"]?.(document)).toEqual({
      printed: true,
      error: null,
    });
    const target = join(mkdtempSync(join(tmpdir(), "pdf-")), "fis.pdf");
    (m.dialog as unknown as { showSaveDialog: unknown }).showSaveDialog = vi.fn(
      async () => ({
        canceled: false,
        filePath: target,
      })
    );
    expect(
      await handlers()["document:save-pdf"]?.({ ...document, fileName: "fis" })
    ).toEqual({
      fileName: "fis.pdf",
      error: null,
    });
    expect([...readFileSync(target)]).toEqual([37]);
    expect(m.app.getPath).toHaveBeenCalledWith("documents");
  });
});

describe("@handijitcom/app-kit/program", () => {
  test("should expose exactly the documented surface", async () => {
    const api = await import("@handijitcom/app-kit/program");
    expect(Object.keys(api).sort()).toEqual(
      [
        "BACKUP_JOB_ID",
        "MAX_IMPORT_ROWS",
        "OUTPUT_ERRORS",
        "PLAIN_ENCRYPTION_HANDLERS",
        "createOperationCall",
        "createOperationJobs",
        "createOutputHandlers",
        "engineProgramOptions",
        "LOCAL_LICENSE_STATES",
        "programLicense",
        "PROGRAM_CONTRACT",
        "PROGRAM_IPC_CONTRACT",
        "backupSettingsSchema",
        "documentPdfSchema",
        "documentPrintSchema",
        "DOCUMENT_CSP",
        "DOCUMENT_WINDOW_OPTIONS",
        "ENCRYPTION_ERRORS",
        "createDocumentHandlers",
        "createProgramBackup",
        "createProgramEncryption",
        "createProgramGuard",
        "createProgramHandlers",
        "createTestFaults",
        "createWhatsAppHandlers",
        "installTestFaults",
        "recordOpenedLink",
        "startProgram",
        "WHATSAPP_ERRORS",
        "whatsAppSchema",
      ].sort()
    );
  });
});
