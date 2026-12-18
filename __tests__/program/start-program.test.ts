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
    secrets: {
      isAvailable: vi.fn(async (): Promise<boolean> => {
        order.push("secret-store");
        return true;
      }),
    },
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
    auth: {
      handlers: { "auth:state": vi.fn() },
      attach: vi.fn(() => void order.push("auth")),
    },
    subscription: {
      start: vi.fn(async () => void order.push("subscription")),
      license: vi.fn((): unknown => ({
        claims: { addons: ["sms", "e-fatura"] },
      })),
      isEntitled: (): boolean => true,
      check: () => ({ ok: true }),
      getState: () => ({ limits: { kayit: 5 } }),
      refresh: vi.fn(async () => ({})),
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
  createSecretStore: vi.fn(() => m.secrets),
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
      afterWindow: (context: unknown) => Promise<void>;
    }) => {
      const context = {
        logger: { warn: vi.fn(), error: vi.fn() },
        policy: {},
        showWindow: vi.fn(() => "window"),
        previewDocument: vi.fn((html: string) => `hd-doc://preview/${html}`),
      };
      (m as { handlers?: unknown }).handlers = options.handlers(context);
      (m as { context?: unknown }).context = context;
      if (m.startResult.value === null) return null;
      await options.beforeWindow(context);
      m.order.push("window");
      await options.afterWindow(context);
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
import {
  PROGRAM_LINK_EVENTS,
  programSchemeOf,
  startProgram,
} from "@handijitcom/app-kit/program";
import { TEST_FAULTS_KEY } from "../../lib/shared/program-test-faults";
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
  m.order.length = 0;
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
      canRememberSignIn: true,
    });
    expect(await handlers()["program:trial"]?.()).toEqual([
      { key: "kayit", label: "kayıt", used: 1, max: 5 },
    ]);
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

  test("should open the window before any key store call, and start the session after it", async () => {
    await startProgram(OPTIONS);
    // The guard: a macOS keychain prompt can never hold the window back.
    expect(m.order).toEqual(["window", "secret-store", "auth", "subscription"]);
    expect(
      (await handlers()["program:info"]?.()) as { canRememberSignIn: boolean }
    ).toMatchObject({ canRememberSignIn: true });
  });

  test("should tell the frame when the key store is denied, and still start", async () => {
    m.secrets.isAvailable.mockRejectedValueOnce(new Error("denied"));
    const program = await startProgram(OPTIONS);
    expect(program).not.toBeNull();
    expect(m.subscription.start).toHaveBeenCalled();
    expect(await handlers()["program:info"]?.()).toMatchObject({
      canRememberSignIn: false,
    });
    const context = (
      m as unknown as {
        context: { logger: { warn: ReturnType<typeof vi.fn> } };
      }
    ).context;
    expect(context.logger.warn).toHaveBeenCalledWith(
      expect.stringMatching(/key store is unavailable/)
    );
  });

  test("should check the session's own store when the build gives one", async () => {
    const own = { isAvailable: vi.fn(async () => false) };
    await startProgram({
      ...OPTIONS,
      auth: { authorizeUrl: "x", secretStore: own } as never,
    });
    expect(own.isAvailable).toHaveBeenCalled();
    expect(m.secrets.isAvailable).not.toHaveBeenCalled();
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
    // The company's ensure first, then the trial's count.
    m.data.request
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ ok: false });
    vi.mocked(createTray).mockClear();
    await startProgram({
      ...OPTIONS,
      firstCompanyName: "X",
      timeZone: "UTC",
      trial: { ...OPTIONS.trial, rules: {} },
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
    expect(await handlers()["program:info"]?.()).toMatchObject({ addons: [] });
    expect(await handlers()["program:trial"]?.()).toEqual([
      { key: "kayit", label: "kayıt", used: 0, max: 5 },
    ]);
  });

  test("should hand the data client to trial rules that read the file", async () => {
    const rules = vi.fn(() => ({}));
    await startProgram({ ...OPTIONS, trial: { ...OPTIONS.trial, rules } });
    expect(rules).toHaveBeenCalledTimes(1);
    expect(rules).toHaveBeenCalledWith(
      expect.objectContaining({ request: expect.any(Function) })
    );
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
  });

  test("should answer null when another instance runs", async () => {
    m.startResult.value = null;
    expect(await startProgram(OPTIONS)).toBeNull();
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
    };
    expect(options.documentPreviews).toBe(true);
    expect(Object.keys(options.contract.invoke)).toContain("outputs:print");
    expect(Object.keys(options.contract.invoke)).toContain("program:invoke");
    expect(Object.keys(options.contract.events)).toContain("outputs:done");
    expect(seen[0]).toMatchObject({
      data: m.data,
      dialog: m.dialog,
      folders: {
        folder: "/c1",
        attachments: "/c1/attachments",
        backups: "/c1/backups",
      },
    });
    expect(handlers()["outputs:print"]?.()).toBe("window");
    const { guard } = seen[0] as {
      guard: { check: (channel: string) => Promise<unknown> };
    };
    m.subscription.isEntitled = () => false;
    expect(await guard.check("outputs:print")).toMatchObject({
      code: "NOT_ENTITLED",
    });
    m.subscription.isEntitled = () => true;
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
        "PROGRAM_CONTRACT",
        "PROGRAM_IPC_CONTRACT",
        "PROGRAM_LINK_EVENTS",
        "programSchemeOf",
        "backupSettingsSchema",
        "documentPdfSchema",
        "documentPrintSchema",
        "DOCUMENT_CSP",
        "DOCUMENT_WINDOW_OPTIONS",
        "createDocumentHandlers",
        "createProgramBackup",
        "createProgramGuard",
        "createProgramHandlers",
        "createTestFaults",
        "installTestFaults",
        "startProgram",
      ].sort()
    );
  });
});

describe("startProgram's way back from handijit.com (6.0, S3)", () => {
  test("registers handijit-<slug>:// and refreshes the licence on a known event", async () => {
    const { startApp } = await import("@handijitcom/electron/main");
    const { createAuth } = await import("@handijitcom/electron/auth");
    const { programScheme } = await import("@handijitcom/electron/build");
    await startProgram(OPTIONS);
    const options = vi.mocked(startApp).mock.lastCall?.[0] as unknown as {
      deepLink: {
        scheme: string;
        parse: (url: URL) => string | null;
        onLink: (link: string) => void;
      };
    };
    expect(options.deepLink.scheme).toBe(programScheme("ornek"));
    expect(options.deepLink.scheme).toBe(programSchemeOf("ornek"));
    expect(options.deepLink.parse(new URL("handijit-ornek://subscribed"))).toBe(
      "subscribed"
    );
    expect(options.deepLink.parse(new URL("handijit-ornek://evil"))).toBeNull();
    for (const event of PROGRAM_LINK_EVENTS)
      expect(options.deepLink.parse(new URL(`handijit-ornek://${event}`))).toBe(
        event
      );
    options.deepLink.onLink("subscribed");
    expect(m.subscription.refresh).toHaveBeenCalled();
    // Offline: the licence is asked for again later; the link is not an error.
    m.subscription.refresh.mockRejectedValueOnce(new Error("offline"));
    options.deepLink.onLink("transfer");
    await Promise.resolve();
    expect(vi.mocked(createAuth).mock.lastCall?.[0]).toMatchObject({
      returnUrl: "handijit-ornek://signed-in",
    });
  });
});
