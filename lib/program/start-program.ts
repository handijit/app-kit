import { join } from "node:path";

import { todayIso } from "@handijitcom/app-kit";
import { bindSchedulerTray, createScheduler } from "@handijitcom/app-kit/main";
import type { Job, Scheduler, StoredJob } from "@handijitcom/app-kit/main";
import { createDataClient, forkDataProcess } from "@handijitcom/data/electron";
import type { DataClient } from "@handijitcom/data/electron";
import { createCompanyRegistry } from "@handijitcom/data/node";
import type {
  BackupService,
  BackupServiceOptions,
} from "@handijitcom/data/node";
import {
  applyTestDataSwitch,
  createSettingsStore,
  createTray,
  startApp,
} from "@handijitcom/electron/main";
import type { Contract } from "@handijitcom/electron";
import type { AppContext, Handlers, Logger } from "@handijitcom/electron/main";
import { COMPANY_CHANNELS } from "@handijitcom/engine-kit";
import { registerLicenseIpc } from "@handijitcom/license/main";
import type { License } from "@handijitcom/license/main";
import { app, BrowserWindow, dialog, shell, utilityProcess } from "electron";
import { z } from "zod";

import { writeFile } from "node:fs/promises";

import { createProgramBackup } from "./program-backup";
import {
  createTestFaults,
  installTestFaults,
  recordOpenedLink,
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
import { createProgramGuard } from "./program-guard";
import type { ProgramGuard } from "./program-guard";
import { createProgramHandlers } from "./program-handlers";
import { createOutputHandlers } from "./program-outputs";
import type { ProgramOutputs } from "./program-outputs";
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
};

/**
 * A program's (or an engine's) own main-side channels beside the program's: printing through a
 * window, files chosen in dialogs, attachments. Its contract is merged into the app's; its
 * channels reach the page through `exposeProgramBridge(extra)`.
 */
type ProgramExtension<C extends Contract = Contract> = {
  readonly contract: C;
  readonly handlers: (context: ProgramExtensionContext) => Handlers<C>;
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
  /** The attachment files a backup packs beside the database. */
  readonly backupAttachments?: (
    folder: string
  ) => BackupServiceOptions<Record<string, unknown>>["attachments"];
  /**
   * The program's install in the company's file (its lists, presets): awaited once the file is
   * open and before the first window; it runs at every start, so it keeps its own mark.
   */
  readonly setup?: (data: DataClient) => Promise<void>;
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
 * records the link instead), the tray, the updater hook, then the window; once it
 * is on screen, the license's start (its stored token, then a background check). The quit waits
 * for the scheduler, the backup at close and the data process. Resolves null when another
 * instance already runs.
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

  const data = createDataClient({
    spawn: () =>
      forkDataProcess(utilityProcess, paths.dataProcess, {
        serviceName: `${name} veri`,
      }),
    init: {
      type: "init",
      dataDirectory: folders.folder,
      backupDirectory: folders.backups,
    },
    logger: log,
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
    readonly backup: ReturnType<typeof createProgramBackup>;
    readonly scheduler: Scheduler;
  };
  let parts: Parts | null = null;
  const ready = (): Parts => parts as Parts;

  const { license } = options;
  const guard = createProgramGuard({ license, writes: options.writeChannels });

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
  const context = await startApp({
    contract: contract as typeof PROGRAM_IPC_CONTRACT,
    rendererRoot: paths.renderer,
    window: { preload: paths.preload, width: 1280, height: 800, title: name },
    // A printout's preview frames hd-doc:// with the document's own policy (electron 1.7).
    documentPreviews: true,
    handlers: (started) => {
      const reach: ProgramExtensionContext = {
        data,
        window: () => started.showWindow(),
        dialog,
        folders,
        guard,
      };
      return {
        // 7.2: the outputs, the export and an import's spreadsheet. They come first, so an engine
        // that brings its own channels of the same names keeps them.
        ...createOutputHandlers({
          data: pageData,
          dialog: dialog as never,
          window: reach.window,
          documentsFolder: () => app.getPath("documents"),
          writeFile: (path, bytes) => writeFile(path, bytes),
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
          window: () => started.showWindow(),
          documentsFolder: () => app.getPath("documents"),
          writeFile: (path, bytes) => writeFile(path, bytes),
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
          data: pageData,
          backup: () => ready().backup.service,
          settings: () => ready().settings,
          seen: () => ready().seen as never,
          info: () => ({ name, product, version: app.getVersion() }),
          channels: pageChannels,
          guard,
          dialog,
          window: () => started.showWindow(),
        }),
      };
    },
    beforeWindow: async (started) => {
      logger = started.logger;
      const [settings, jobs, seen] = await Promise.all([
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
      ]);
      const attachments = options.backupAttachments?.(folders.attachments);
      const backup = createProgramBackup({
        data,
        directory: folders.backups,
        program: {
          slug: product,
          productName: name,
          version: app.getVersion(),
        },
        settings,
        ...(attachments === undefined ? {} : { attachments }),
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
      parts = { settings, seen, backup, scheduler };

      registerLicenseIpc({ license, policy: started.policy });
      await data.whenReady();
      // Every program's file is its company (ORTAK section 1): a new file is set up as the
      // registry's company before the program's own setup and the first window.
      await data.request({
        type: "op",
        channel: COMPANY_CHANNELS.ensure,
        input: { id: company.id, name: company.name },
        actorId: null,
      });
      await options.setup?.(data);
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
      await scheduler.start();
      options.updater?.(started);
    },
    // The license once the window is on screen: its gate covers the program until the stored
    // token is read (and, on a computer without one, until the key is entered).
    afterWindow: async () => {
      await license.start();
    },
  });
  if (context === null) return null;
  const { backup, scheduler } = ready();

  // ELECTRON_APP section 7: the quit waits for the scheduler, the backup at close and the data
  // process, then quits again on the next turn.
  let isClosing = false;
  app.on("before-quit", (event) => {
    if (isClosing) return;
    event.preventDefault();
    isClosing = true;
    void (async () => {
      await scheduler.stop();
      await backup.atClose();
      await data.stop();
    })()
      .catch(onError)
      .finally(() => setImmediate(() => app.quit()));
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
