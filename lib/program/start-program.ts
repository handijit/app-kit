import { join } from "node:path";

import { createInFlight, DEFAULT_LABELS, todayIso } from "@handijitcom/app-kit";
import { bindSchedulerTray, createScheduler } from "@handijitcom/app-kit/main";
import type { Job, Scheduler, StoredJob } from "@handijitcom/app-kit/main";
import { createDataClient, forkDataProcess } from "@handijitcom/data/electron";
import type { DataClient } from "@handijitcom/data/electron";
import type { DataKey, DataRequest } from "@handijitcom/data";
import { createCompanyRegistry } from "@handijitcom/data/node";
import type {
  BackupService,
  BackupServiceOptions,
} from "@handijitcom/data/node";
import {
  applyTestDataSwitch,
  claimSingleInstance,
  createSecretStore,
  createSettingsStore,
  createTray,
  startApp,
} from "@handijitcom/electron/main";
import type { Contract } from "@handijitcom/electron";
import type {
  AppContext,
  Handlers,
  Logger,
  SerialPortAccess,
} from "@handijitcom/electron/main";
import { COMPANY_CHANNELS } from "@handijitcom/engine-kit";
import { registerLicenseIpc } from "@handijitcom/license/main";
import type { License } from "@handijitcom/license/main";
import {
  app,
  autoUpdater,
  BrowserWindow,
  dialog,
  nativeTheme,
  powerMonitor,
  session,
  shell,
  utilityProcess,
} from "electron";
import { z } from "zod";

import { logFaults } from "./log-faults";
import { createProgramBackup } from "./program-backup";
import {
  createTestFaults,
  installTestFaults,
  recordOpenedLink,
  testUnsavedAnswer,
} from "./program-test-faults";
import {
  createDocumentHandlers,
  DOCUMENT_WINDOW_OPTIONS,
} from "./program-documents";
import {
  backupSettingsSchema,
  PROGRAM_CONTRACT,
  seenSchema,
} from "./program-contract";
import { createProgramEncryption } from "./program-encryption";
import { createPreparingWindow, PREPARING_SWITCH } from "./preparing-window";
import { createProgramErase } from "./program-erase";
import { saveFile } from "./save-file";
import { createProgramOpening } from "./program-opening";
import { createProgramGuard } from "./program-guard";
import type { ProgramGuard } from "./program-guard";
import { createLeaveQuestion } from "./program-leave";
import { createProgramHandlers } from "./program-handlers";
import { createProgramChanges } from "./program-changes";
import { createProgramWindows, windowPlacesSchema } from "./program-windows";
import type { ProgramWindowOptions, ProgramWindows } from "./program-windows";
import { createOutputHandlers } from "./program-outputs";
import type { ProgramOutputs } from "./program-outputs";
import { createProgramTextSize, textSizeSchema } from "./program-text-size";
import { createWhatsAppHandlers } from "./program-whatsapp";

/** Main's contract of a program: the program's channels (the license registers its own). */
const PROGRAM_IPC_CONTRACT = {
  invoke: { ...PROGRAM_CONTRACT.invoke },
  events: { ...PROGRAM_CONTRACT.events },
};

type ProgramContext = AppContext<typeof PROGRAM_IPC_CONTRACT>;

/** What a program's own main-side channels reach (`ProgramOptions.extension`). */
type ProgramExtensionContext = {
  /** The data process's client. */
  readonly data: DataClient;
  /** The program's window (shown, created when none is open). */
  readonly window: () => BrowserWindow;
  /**
   * Opens another window of the program (8.14), a kitchen's screen on a second monitor: the page's
   * `ProgramFrame` draws the screen its `windows` names for the path, without the menu and the top
   * bar. One window per id, brought to the front when it is open; where it stood is kept, and it
   * opens on the main display when that monitor is gone. It closes with the program's own window.
   * Null while the records are not open or the computer has no license: only the program's own window
   * asks for those.
   */
  readonly openWindow: (
    options: ProgramWindowOptions
  ) => Promise<BrowserWindow | null>;
  /** Electron's `dialog` (open and save dialogs). */
  readonly dialog: typeof dialog;
  /** The company's folders: its file, its attachments, its backups. */
  readonly folders: {
    readonly folder: string;
    readonly attachments: string;
    readonly backups: string;
  };
  /**
   * The license's guard: a handler that writes asks `guard.check(channel)` first and answers the
   * refusal (name the channel in `writeChannels` so the guard treats it as a write).
   */
  readonly guard: ProgramGuard;
  /**
   * An encrypted program's key (7.5, `encryption`), for its attachment files; it waits until the
   * user is past the recovery code. Absent in a program whose data is not encrypted.
   */
  readonly dataKey?: () => Promise<DataKey>;
  /** The program's one serial port (7.14, `serialPort`); null in a program that asked for none. */
  readonly serialPort: SerialPortAccess | null;
};

/**
 * A program's (or an engine's) own main-side channels beside the program's: printing through a
 * window, files chosen in dialogs, attachments. Its contract is merged into the app's; its
 * channels reach the page through `exposeProgramBridge(extra)`.
 */
type ProgramExtension<C extends Contract = Contract> = {
  readonly contract: C;
  readonly handlers: (context: ProgramExtensionContext) => Handlers<C>;
  /** Runs at the quit, before the backup (7.5): the copies opened outside are cleared there. */
  readonly atQuit?: () => Promise<void>;
};

/** What a program is: its identity, its data process, its license and its hooks. */
type ProgramOptions = {
  /** The program's slug (ORTAK §15): its license, its backups, its logo's pictogram. */
  readonly product: string;
  /** The name people see, ASCII. */
  readonly name: string;
  /** An absolute path of the tray icon; none: no tray. */
  readonly trayIcon?: string;
  /** The bundled files: the page's folder, the preload, the data process's entry. */
  readonly paths: {
    readonly renderer: string;
    readonly preload: string;
    readonly dataProcess: string;
  };
  /** The data process's channels a page may call (`program:invoke`); every other is refused. */
  readonly channels: Iterable<string>;
  /**
   * Those that write: refused while the license is read-only (`license.isWritable()` false,
   * ORTAK section 11). An extension's channels that write are named here too, so its handlers'
   * `guard.check` treats them as writes.
   */
  readonly writeChannels: Iterable<string>;
  /** The program's own main-side channels (an engine's printing, files, attachments). */
  readonly extension?: ProgramExtension;
  /**
   * What the engine adds to the documents its data process renders (`outputs.render`): an
   * output's name and a record's photos (7.2).
   */
  readonly outputs?: (context: ProgramExtensionContext) => ProgramOutputs;
  /**
   * The license (`createLicense` of `@handijitcom/license/main` for the build target `handijit`,
   * `createLocalLicense` for `test`), for the same product: started once the window is on screen,
   * its channels registered for the page, its `isWritable()` read in front of every write.
   */
  readonly license: License;
  /**
   * The build target's test hooks: honours `--handijit-app-data` (`applyTestDataSwitch`) and,
   * with it, the test faults of the error and loading states (`setProgramTestFault`).
   */
  readonly testHooks?: boolean;
  /** Wires the updater (`startProgramUpdater`) once the window's security is up. */
  readonly updater?: (context: ProgramContext) => void;
  /** The program's own scheduled jobs beside the automatic backup. */
  readonly jobs?: (data: DataClient) => readonly Job[];
  /**
   * The attachment files a backup packs beside the database: by default (7.6) the company's
   * attachments folder, so a file the data names is packed or said to be missing.
   */
  readonly backupAttachments?: (
    folder: string
  ) => BackupServiceOptions<Record<string, unknown>>["attachments"];
  /**
   * The program's install in the company's file (its lists, presets): awaited once the file is
   * open and before the first window; it runs at every start and after a restore, so it keeps its
   * own mark.
   */
  readonly setup?: (data: DataClient) => Promise<void>;
  /**
   * The data file is encrypted (7.5, a program that keeps health records; the engine's data host
   * is `encrypted` too, and `ProgramFrame` takes `encryption`). The key is kept by the operating
   * system (`@handijitcom/electron` 2.2). The data is opened once the window is up and the user has
   * the recovery code: `setup` and the jobs run then. `databaseFile`: the data host's file name.
   */
  readonly encryption?: { readonly databaseFile: string };
  /**
   * The page may use one serial port, the one its user chose (7.14: a shop's scale); no other
   * device. The choice is made over the extension's own channels (`context.serialPort`). Default:
   * no device at all.
   */
  readonly serialPort?: boolean;
  /** The first company's name, when the installation has none. Default "Firmam". */
  readonly firstCompanyName?: string;
  /** The company's time zone, for the scheduler. Default `Europe/Istanbul`. */
  readonly timeZone?: string;
};

/** A running program. */
type Program = {
  readonly context: ProgramContext;
  readonly data: DataClient;
  readonly backup: BackupService<Record<string, unknown>>;
  readonly scheduler: Scheduler;
};

const jobsSchema = z.object({
  jobs: z
    .record(
      z.string(),
      z.object({
        lastRunAt: z.string().nullable(),
        lastOkAt: z.string().nullable(),
        lastResult: z.enum(["ok", "failed"]).nullable(),
        lastError: z.string().nullable(),
      })
    )
    .default({}),
});

/**
 * Starts a Han Dijit desktop program (one function, so no program and no engine copies its
 * start): the test data switch of a local build, the development data folder when unpackaged
 * (ELECTRON_APP section 8), the company registry (`companies/<id>/{data.sqlite, attachments,
 * backups}`, ORTAK section 1), the data process in Electron's utility process, the license's
 * guard in front of every page call, the backup with its automatic job and the program's jobs on
 * app-kit's scheduler, the backup at close, WhatsApp opened with a ready text (a test build
 * records the link instead), the question before a close drops unsaved work, the tray, the updater hook, then the window; once it
 * is on screen, the license's start (its stored token, then a background check). The quit waits
 * for the scheduler, the backup at close and the data process. Resolves null when another
 * instance already runs: that one comes to the front, and this process has written nothing.
 */
const startProgram = async (
  options: ProgramOptions
): Promise<Program | null> => {
  const { name, product, paths } = options;
  const timeZone = options.timeZone ?? "Europe/Istanbul";
  // A test's data folder also brings the fault switch board for its error and loading states.
  const faults = applyTestDataSwitch(options.testHooks === true)
    ? createTestFaults()
    : null;
  if (faults !== null) installTestFaults(faults);
  if (!app.isPackaged)
    app.setPath(
      "userData",
      join(app.getPath("appData"), `${name} (geliştirme)`)
    );
  // Before the first byte in the data folder: a second launch leaves it as it is (8.27.2).
  if (!claimSingleInstance()) return null;
  const userData = app.getPath("userData");
  const registry = createCompanyRegistry({ root: userData });
  const company =
    registry.list()[0] ??
    registry.create({ name: options.firstCompanyName ?? "Firmam" });
  registry.markOpened(company.id);
  const folders = registry.paths(company.id);

  let logger: Logger | null = null;
  const log = {
    warn: (message: string, context?: Record<string, unknown>) =>
      logger?.warn(message, context),
    error: (message: string, context?: Record<string, unknown>) =>
      logger?.error(message, context),
  };
  const onError = (cause: unknown): void => {
    log.error("program", { cause: String(cause) });
  };

  const init: Extract<DataRequest, { type: "init" }> = {
    type: "init",
    dataDirectory: folders.folder,
    backupDirectory: folders.backups,
  };
  // What is opened once the key is there: with a plain file, before the window.
  let openData: () => Promise<void>;
  const open = async (): Promise<void> => {
    await openData();
    await ready().scheduler.start();
  };
  const encryption =
    options.encryption === undefined
      ? null
      : createProgramEncryption({
          vault: createSecretStore(),
          dataFile: join(folders.folder, options.encryption.databaseFile),
          open,
          capacity: () => client.request({ type: "capacity" }),
          rekey: async (dataKey) => {
            // A process that could not open the file again is left; the next one opens it.
            await client.request({ ...init, dataKey }).catch(async (cause) => {
              onError(cause);
              await client.stop();
            });
          },
          onError,
        });
  // Data that does not open (a damaged file) is a screen of the program, never a failed start.
  const opening = encryption ?? createProgramOpening({ open, onError });
  const healthOf = (): Promise<string | null> =>
    client.request<{ health: string }>({ type: "manifest" }).then(
      ({ health }) => health,
      () => null
    );

  const client = createDataClient({
    spawn: () =>
      forkDataProcess(utilityProcess, paths.dataProcess, {
        serviceName: `${name} veri`,
      }),
    init:
      encryption === null
        ? init
        : async () => ({ ...init, dataKey: await encryption.key() }),
    logger: log,
  });
  let frame: ProgramContext | null = null;
  let windows: ProgramWindows | null = null;
  const textSize = createProgramTextSize({
    store: () => ready().view,
    isPage: (url) => (frame as ProgramContext).policy.isTrustedAppUrl(url),
  });
  // A page tells of what a save left a moment after its answer.
  const requests = createInFlight({ pauseMs: 60 });
  const leave = createLeaveQuestion({
    requests,
    ask: async (page) => {
      const answer = faults === null ? undefined : testUnsavedAnswer();
      if (answer !== undefined) return answer;
      const words = DEFAULT_LABELS.unload;
      const { response } = await dialog.showMessageBox(
        (page === undefined ? undefined : windows?.find(page)) ??
          (frame as ProgramContext).showWindow(),
        {
          type: "warning",
          title: words.title,
          message: words.message,
          detail: words.detail,
          buttons: [words.stay, words.leave],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        }
      );
      return response === 1;
    },
  });
  // Nothing is awaited before `startApp`: its scheme registration must come before `ready`.
  type Parts = {
    readonly settings: Awaited<
      ReturnType<
        typeof createSettingsStore<z.infer<typeof backupSettingsSchema>>
      >
    >;
    readonly seen: Awaited<
      ReturnType<typeof createSettingsStore<z.infer<typeof seenSchema>>>
    >;
    readonly places: Awaited<
      ReturnType<typeof createSettingsStore<z.infer<typeof windowPlacesSchema>>>
    >;
    readonly view: Awaited<
      ReturnType<typeof createSettingsStore<z.infer<typeof textSizeSchema>>>
    >;
    readonly backup: ReturnType<typeof createProgramBackup>;
    readonly scheduler: Scheduler;
  };
  let parts: Parts | null = null;
  const ready = (): Parts => parts as Parts;

  const { license } = options;
  const guard = createProgramGuard({
    license,
    writes: [...options.writeChannels, "backup:erase-all"],
  });

  const erasure = createProgramErase({
    data: client,
    backup: () => ready().backup,
    folder: folders.folder,
    attachments: folders.attachments,
    guard,
    onWiped: async () => {
      windows?.closeAll();
      // The drafts and marks a page kept.
      await session.defaultSession.clearStorageData({
        storages: ["localstorage"],
      });
      const { settings, seen, places } = ready();
      await settings.set(backupSettingsSchema.parse({}));
      await seen.set({ seen: [] });
      await places.set({ windows: {} });
      await textSize.set("normal");
    },
    onErased: () => openData().catch(onError),
    onError,
  });
  // What the pages, the jobs and the program's own channels reach: nothing writes during an erasure.
  const data = logFaults(erasure.hold(client), log);

  // What a page's calls reach: a test build's faults included.
  const pageData = faults === null ? data : faults.wrap(data);
  const pageChannels: ReadonlySet<string> = new Set(options.channels);
  const extension = options.extension;
  const contract =
    extension === undefined
      ? PROGRAM_IPC_CONTRACT
      : {
          invoke: {
            ...PROGRAM_IPC_CONTRACT.invoke,
            ...extension.contract.invoke,
          },
          events: {
            ...PROGRAM_IPC_CONTRACT.events,
            ...extension.contract.events,
          },
        };
  // A test takes the first window for the program's own, so it has to ask for this one.
  const preparing =
    faults !== null && !app.commandLine.hasSwitch(PREPARING_SWITCH)
      ? null
      : createPreparingWindow({
          name,
          backups: folders.backups,
          createWindow: (given) => new BrowserWindow(given),
          isDark: () => nativeTheme.shouldUseDarkColors,
          takeFocus: () => {
            if (process.platform === "darwin") app.focus({ steal: true });
          },
          onError,
        });
  const context = await startApp({
    contract: contract as typeof PROGRAM_IPC_CONTRACT,
    rendererRoot: paths.renderer,
    window: { preload: paths.preload, width: 1280, height: 800, title: name },
    // A printout's preview frames hd-doc:// with the document's own policy (electron 1.7).
    documentPreviews: true,
    serialPort: options.serialPort === true,
    handlers: (started) => {
      const others = createProgramWindows({
        preload: paths.preload,
        policy: started.policy,
        places: () => ready().places,
        isReady: () =>
          opening.isOpen() &&
          license.getState().status !== "activation-required" &&
          started.getWindow() !== null,
        onError,
      });
      windows = others;
      // A dialog belongs to the window it was asked in.
      const asking = (): BrowserWindow =>
        others.list().find((window) => window.isFocused()) ??
        started.showWindow();
      const changes = createProgramChanges({
        writes: options.writeChannels,
        tell: (writer) => {
          for (const window of [started.getWindow(), ...others.list()])
            if (window !== null)
              started.emitter.send(
                window.webContents,
                window.webContents.id === writer
                  ? "program:wrote"
                  : "program:changed",
                null
              );
        },
      });
      const reach: ProgramExtensionContext = {
        data,
        window: () => started.showWindow(),
        openWindow: others.open,
        dialog,
        folders,
        guard,
        serialPort: started.serialPort,
        ...(encryption === null ? {} : { dataKey: encryption.key }),
      };
      return changes.watch({
        ...opening.handlers,
        ...textSize.handlers,
        ...erasure.handlers,
        "program:unsaved": ({ isUnsaved }, { sender }) => {
          leave.report(isUnsaved, sender.id);
          return null;
        },
        // 7.2: the outputs, the export and an import's spreadsheet. They come first, so an engine
        // that brings its own channels of the same names keeps them.
        ...createOutputHandlers({
          data: pageData,
          dialog: dialog as never,
          window: asking,
          documentsFolder: () => app.getPath("documents"),
          writeFile: saveFile,
          today: () => todayIso(Date.now(), timeZone),
          channels: pageChannels,
          guard,
          ...(options.outputs === undefined
            ? {}
            : { outputs: options.outputs(reach) }),
        }),
        ...(extension?.handlers(reach) as object | undefined),
        ...createDocumentHandlers({
          createWindow: (title) =>
            new BrowserWindow({ ...DOCUMENT_WINDOW_OPTIONS, title }) as never,
          dialog,
          window: asking,
          documentsFolder: () => app.getPath("documents"),
          writeFile: saveFile,
          previewDocument: (html) => started.previewDocument(html),
        }),
        // 7.1: WhatsApp with a ready text; a test build records the link and opens nothing.
        ...createWhatsAppHandlers({
          hasApp: () => app.getApplicationNameForProtocol("whatsapp://") !== "",
          open:
            faults === null
              ? (url) => shell.openExternal(url)
              : recordOpenedLink,
        }),
        ...createProgramHandlers({
          data: {
            request: (request) => requests.track(pageData.request(request)),
          },
          backup: () => ready().backup.service,
          settings: () => ready().settings,
          seen: () => ready().seen as never,
          info: () => ({ name, product, version: app.getVersion() }),
          channels: pageChannels,
          guard,
          dialog,
          window: asking,
          isDamaged: async () => (await healthOf()) === "corrupt",
          // Another computer's or an older version's data gets what every start gives it.
          onRestored: async () => {
            if (opening.isOpen()) await openData().catch(onError);
          },
          ...(encryption === null
            ? {}
            : {
                encryption: {
                  isSound: async () => (await healthOf()) === "ok",
                  lost: encryption,
                },
              }),
        }),
      } as Handlers<typeof PROGRAM_IPC_CONTRACT>);
    },
    beforeWindow: async (started) => {
      logger = started.logger;
      frame = started;
      app.on("browser-window-created", (_event, window) => {
        // A printout's window has nothing to lose.
        const isFrame = (): boolean => started.getWindow() === window;
        const page = window.webContents.id;
        textSize.watch(window);
        window.on("close", (event) => {
          // The other windows close with the program's own, so it asks about them too.
          if (leave.isHeld(() => window.close(), isFrame() ? undefined : page))
            event.preventDefault();
        });
        window.on("closed", () => {
          leave.report(false, page);
          textSize.forget(window);
          const own = started.getWindow();
          if (own === null || own === window) windows?.closeAll();
        });
        // The question was asked above; the page's own (`beforeunload`) would only block the close.
        window.webContents.on("will-prevent-unload", (event) =>
          event.preventDefault()
        );
        window.webContents.on("render-process-gone", () => {
          leave.report(false, page);
        });
      });
      // Neither waits for an answer: the installer already runs, the computer goes off anyway.
      autoUpdater.on("before-quit-for-update", leave.release);
      powerMonitor.on("shutdown", () => {
        leave.release();
        preparing?.release();
      });
      if (preparing !== null) app.on("second-instance", preparing.focus);
      const [settings, jobs, seen, places, view] = await Promise.all([
        createSettingsStore({
          schema: backupSettingsSchema,
          directory: folders.folder,
          fileName: "backup.json",
        }),
        createSettingsStore({
          schema: jobsSchema,
          directory: userData,
          fileName: "jobs.json",
        }),
        // What the user has seen belongs to this computer.
        createSettingsStore({
          schema: seenSchema,
          directory: userData,
          fileName: "seen.json",
        }),
        createSettingsStore({
          schema: windowPlacesSchema,
          directory: userData,
          fileName: "windows.json",
        }),
        createSettingsStore({
          schema: textSizeSchema,
          directory: userData,
          fileName: "view.json",
        }),
      ]);
      const attachments = options.backupAttachments?.(folders.attachments) ?? {
        directory: folders.attachments,
      };
      const backup = createProgramBackup({
        data: client,
        directory: folders.backups,
        program: {
          slug: product,
          productName: name,
          version: app.getVersion(),
        },
        settings,
        attachments,
        ...(encryption === null ? {} : { dataKey: encryption.backupKey }),
        onError,
      });
      const scheduler = createScheduler({
        store: {
          load: () => jobs.get().jobs as Record<string, StoredJob>,
          save: (next) => jobs.set({ jobs: next }),
        },
        timeZone,
        onError: (job, cause) =>
          log.error(`job ${job.id}`, { cause: String(cause) }),
      });
      scheduler.register(backup.job);
      for (const job of options.jobs?.(data) ?? []) scheduler.register(job);
      parts = { settings, seen, places, view, backup, scheduler };

      registerLicenseIpc({ license, policy: started.policy });
      openData = async () => {
        await client.whenReady();
        await erasure.finish();
        // Every program's file is its company (ORTAK section 1): a new file is set up as the
        // registry's company before the program's own setup and the first screen.
        await client.request({
          type: "op",
          channel: COMPANY_CHANNELS.ensure,
          input: { id: company.id, name: company.name },
          actorId: null,
        });
        await options.setup?.(client);
      };
      // An encrypted program's window is already there when its data is opened.
      if (encryption === null)
        await (preparing?.during(opening.start) ?? opening.start());
      if (options.trayIcon !== undefined)
        bindSchedulerTray({
          scheduler,
          programName: name,
          tray: createTray({
            icon: options.trayIcon,
            tooltip: name,
            onOpen: () => started.showWindow(),
          }),
        });
      options.updater?.(started);
    },
    // The license once the window is on screen: its gate covers the program until the stored
    // token is read (and, on a computer without one, until the key is entered).
    // An encrypted file's key comes after it, for the same reason: the key store may ask.
    afterWindow: async () => {
      preparing?.close();
      try {
        await license.start();
      } finally {
        await encryption?.start();
      }
    },
  }).catch((cause: unknown) => {
    preparing?.hide();
    throw cause;
  });
  if (context === null) return null;
  const { backup, scheduler } = ready();

  // ELECTRON_APP section 7: the quit waits for the scheduler, the backup at close and the data
  // process, then quits again on the next turn. A quit asked meanwhile (electron asks one of its own
  // once its log is on the disk) is held too, or the backup would be cut short.
  let isClosing = false;
  let isClosed = false;
  app.on("before-quit", (event) => {
    if (isClosed) return;
    event.preventDefault();
    if (isClosing) return;
    // First of all: a user who stays keeps the data process, the scheduler and the whole program.
    if (leave.isHeld(() => app.quit())) return;
    isClosing = true;
    leave.release();
    // Opened again from here on, the program ends whole and then starts once more (8.27.2).
    context.beginEnding();
    void (async () => {
      await options.extension?.atQuit?.().catch(onError);
      await scheduler.stop();
      // Data that never opened has nothing to back up, and its key would be waited for.
      if (opening.isOpen()) await backup.atClose();
      await client.stop();
    })()
      .catch(onError)
      .finally(() => {
        isClosed = true;
        setImmediate(() => app.quit());
      });
  });

  return {
    context,
    data,
    backup: backup.service,
    scheduler,
  };
};

export type {
  Program,
  ProgramContext,
  ProgramExtension,
  ProgramExtensionContext,
  ProgramOptions,
};
export { PROGRAM_IPC_CONTRACT, startProgram };
