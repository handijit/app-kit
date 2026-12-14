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
  return {
    listeners,
    store,
    app: {
      isPackaged: false,
      getPath: vi.fn((name: string) =>
        name === "appData" ? "/AppData" : "/UserData"
      ),
      setPath: vi.fn(),
      getVersion: () => "1.2.3",
      relaunch: vi.fn(),
      quit: vi.fn(),
      on: vi.fn(
        (
          name: string,
          listener: (event: { preventDefault: () => void }) => void
        ) => listeners.set(name, listener)
      ),
    },
    dialog: { showOpenDialog: vi.fn() },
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
      request: vi.fn(async (): Promise<unknown> => ({
        ok: true,
        value: { kayit: 1 },
      })),
      whenReady: vi.fn(async () => ({})),
      stop: vi.fn(async () => undefined),
    },
    spawn: { fork: vi.fn() },
    auth: { handlers: { "auth:state": vi.fn() }, attach: vi.fn() },
    subscription: {
      start: vi.fn(async () => undefined),
      license: vi.fn((): unknown => ({
        claims: { addons: ["sms", "e-fatura"] },
      })),
      isEntitled: () => true,
      check: () => ({ ok: true }),
      getState: () => ({ limits: { kayit: 5 } }),
    },
    scheduler: {
      register: vi.fn(),
      start: vi.fn(async () => undefined),
      stop: vi.fn(async () => undefined),
    },
    backup: {
      service: { directory: "/c1/backups", list: vi.fn(async () => []) },
      job: { id: "transfer.backup.auto" },
      atClose: vi.fn(async () => null),
    },
    startResult: { value: "context" as unknown },
    tray: { dispose: vi.fn() },
  };
});

vi.mock("electron", () => ({
  app: m.app,
  dialog: m.dialog,
  utilityProcess: m.utilityProcess,
}));
vi.mock("@handijitcom/data/node", () => ({
  createCompanyRegistry: vi.fn(() => m.registry),
}));
vi.mock("@handijitcom/data/electron", () => ({
  createDataClient: vi.fn(
    (options: {
      spawn: () => unknown;
      logger: { warn: (message: string) => void };
    }) => {
      options.spawn();
      options.logger.warn("before the logger");
      return m.data;
    }
  ),
  forkDataProcess: m.spawn.fork,
}));
vi.mock("@handijitcom/electron/auth", () => ({
  authContract: {
    invoke: { "auth:state": {} },
    events: { "auth:changed": {} },
  },
  createAuth: vi.fn(() => m.auth),
}));
vi.mock("@handijitcom/electron/main", () => ({
  applyTestDataSwitch: vi.fn(),
  createSettingsStore: vi.fn(
    async ({ schema }: { schema: { parse: (value: unknown) => object } }) =>
      m.store(schema.parse({}))
  ),
  createTray: vi.fn(() => m.tray),
  startApp: vi.fn(
    async (options: {
      handlers: (
        context: unknown
      ) => Record<string, (input?: unknown) => unknown>;
      beforeWindow: (context: unknown) => Promise<void>;
    }) => {
      const context = {
        logger: { warn: vi.fn(), error: vi.fn() },
        policy: {},
        showWindow: vi.fn(() => "window"),
      };
      (m as { handlers?: unknown }).handlers = options.handlers(context);
      (m as { context?: unknown }).context = context;
      if (m.startResult.value === null) return null;
      await options.beforeWindow(context);
      return m.startResult.value;
    }
  ),
}));
vi.mock("@handijitcom/subscription/main", () => ({
  createSubscription: vi.fn(() => m.subscription),
  registerSubscriptionIpc: vi.fn(),
  createAddonPredicate: vi.fn(() => (addon: string) => addon === "sms"),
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
vi.mock("../../lib/program/program-backup", () => ({
  createProgramBackup: vi.fn(
    (options: { onError: (cause: unknown) => void }) => {
      options.onError(new Error("backup"));
      return m.backup;
    }
  ),
}));

import { defineTrialCounters } from "@handijitcom/engine-kit";
import { createTray, applyTestDataSwitch } from "@handijitcom/electron/main";
import { bindSchedulerTray } from "@handijitcom/app-kit/main";
import { startProgram } from "@handijitcom/app-kit/program";
import { createProgramBackup } from "../../lib/program/program-backup";

const OPTIONS = {
  product: "ornek",
  name: "Han Dijit Ornek",
  paths: { renderer: "/r", preload: "/p.cjs", dataProcess: "/d.js" },
  channels: ["records:list"],
  writeChannels: ["records:save"],
  trial: {
    counters: defineTrialCounters([
      { key: "kayit", label: "kayıt", window: "total" },
    ]),
    usageChannel: "program.trial.usage",
  },
  auth: { authorizeUrl: "x" } as never,
};

type Handlers = Record<string, (input?: unknown, event?: unknown) => unknown>;
const handlers = (): Handlers =>
  (m as unknown as { handlers: Handlers }).handlers;

beforeEach(() => {
  m.startResult.value = "context";
  m.listeners.clear();
  m.app.isPackaged = false;
  m.registry.list.mockReturnValue([]);
});

describe("startProgram", () => {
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
      subscription: { apiBaseUrl: "https://api" },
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
    expect(program).toMatchObject({
      context: "context",
      data: m.data,
      backup: m.backup.service,
    });
    expect(await handlers()["program:info"]?.()).toEqual({
      name: "Han Dijit Ornek",
      product: "ornek",
      version: "1.2.3",
      addons: ["sms"],
    });
    expect(await handlers()["program:trial"]?.()).toEqual([
      { key: "kayit", label: "kayıt", used: 1, max: 5 },
    ]);
    expect(await handlers()["backup:list"]?.()).toEqual([]);
    expect(await handlers()["backup:settings"]?.()).toMatchObject({
      autoEnabled: true,
    });
    handlers()["program:restart"]?.();
    expect(m.app.relaunch).toHaveBeenCalled();
    m.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: true,
      filePaths: [],
    });
    expect(await handlers()["backup:restore"]?.({})).toEqual({
      restored: false,
    });
    expect(m.dialog.showOpenDialog.mock.lastCall?.[0]).toBe("window");
  });

  test("should wait for the scheduler, the backup and the data process at quit", async () => {
    await startProgram(OPTIONS);
    const preventDefault = vi.fn();
    m.listeners.get("before-quit")?.({ preventDefault });
    m.listeners.get("before-quit")?.({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
    expect(m.scheduler.stop).toHaveBeenCalled();
    expect(m.backup.atClose).toHaveBeenCalled();
    expect(m.data.stop).toHaveBeenCalled();
  });

  test("should quit even when closing fails", async () => {
    m.data.stop.mockRejectedValueOnce(new Error("busy"));
    m.app.quit.mockClear();
    await startProgram(OPTIONS);
    m.listeners.get("before-quit")?.({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(m.app.quit).toHaveBeenCalled());
  });

  test("should keep the packaged folder and the existing company, without tray, add-ons or counts", async () => {
    m.app.isPackaged = true;
    m.app.setPath.mockClear();
    m.registry.list.mockReturnValue([{ id: "c0", name: "Eski" }]);
    m.registry.create.mockClear();
    m.subscription.license.mockReturnValueOnce(null).mockReturnValueOnce(null);
    m.data.request.mockResolvedValueOnce({ ok: false });
    vi.mocked(createTray).mockClear();
    await startProgram({
      ...OPTIONS,
      firstCompanyName: "X",
      timeZone: "UTC",
      trial: { ...OPTIONS.trial, rules: {} },
    });
    expect(m.app.setPath).not.toHaveBeenCalled();
    expect(m.registry.create).not.toHaveBeenCalled();
    expect(createTray).not.toHaveBeenCalled();
    expect(applyTestDataSwitch).toHaveBeenLastCalledWith(false);
    expect(await handlers()["program:info"]?.()).toMatchObject({ addons: [] });
    expect(await handlers()["program:trial"]?.()).toEqual([
      { key: "kayit", label: "kayıt", used: 0, max: 5 },
    ]);
  });

  test("should answer null when another instance runs", async () => {
    m.startResult.value = null;
    expect(await startProgram(OPTIONS)).toBeNull();
  });
});

describe("@handijitcom/app-kit/program", () => {
  test("should expose exactly the documented surface", async () => {
    const api = await import("@handijitcom/app-kit/program");
    expect(Object.keys(api).sort()).toEqual(
      [
        "BACKUP_JOB_ID",
        "PROGRAM_CONTRACT",
        "PROGRAM_IPC_CONTRACT",
        "backupSettingsSchema",
        "createProgramBackup",
        "createProgramGuard",
        "createProgramHandlers",
        "startProgram",
      ].sort()
    );
  });
});
