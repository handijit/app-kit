import { join } from "node:path";

import { bindSchedulerTray, createScheduler } from "@handijitcom/app-kit/main";
import type { Job, Scheduler, StoredJob } from "@handijitcom/app-kit/main";
import { createDataClient, forkDataProcess } from "@handijitcom/data/electron";
import type { DataClient } from "@handijitcom/data/electron";
import { createCompanyRegistry } from "@handijitcom/data/node";
import type {
  BackupService,
  BackupServiceOptions,
} from "@handijitcom/data/node";
import { authContract, createAuth } from "@handijitcom/electron/auth";
import type { Auth, AuthOptions } from "@handijitcom/electron/auth";
import {
  applyTestDataSwitch,
  createSettingsStore,
  createTray,
  startApp,
} from "@handijitcom/electron/main";
import type { AppContext, Logger } from "@handijitcom/electron/main";
import type { TrialCounters, TrialRule } from "@handijitcom/engine-kit";
import {
  createAddonPredicate,
  createSubscription,
  registerSubscriptionIpc,
} from "@handijitcom/subscription/main";
import type {
  Subscription,
  SubscriptionOptions,
} from "@handijitcom/subscription/main";
import { app, dialog, utilityProcess } from "electron";
import { z } from "zod";

import { createProgramBackup } from "./program-backup";
import { backupSettingsSchema, PROGRAM_CONTRACT } from "./program-contract";
import { countsOf, createProgramGuard } from "./program-guard";
import { createProgramHandlers } from "./program-handlers";

/** Main's contract of a program: the session's channels and the program's. */
const PROGRAM_IPC_CONTRACT = {
  invoke: { ...authContract.invoke, ...PROGRAM_CONTRACT.invoke },
  events: { ...authContract.events, ...PROGRAM_CONTRACT.events },
};

type ProgramContext = AppContext<typeof PROGRAM_IPC_CONTRACT>;

/** What a program is: its identity, its data process, its licence and its hooks. */
type ProgramOptions = {
  /** The program's slug (D36): its licence, its backups, its logo's pictogram. */
  readonly product: string;
  /** The name people see (D28), ASCII. */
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
  /** Those that write: refused while no licence is in force (ORTAK section 11). */
  readonly writeChannels: Iterable<string>;
  /** The trial: its counters, the rule of each counted channel and the data process's count. */
  readonly trial: {
    readonly counters: TrialCounters;
    readonly rules?: Readonly<Record<string, TrialRule>>;
    /** The data process's channel that answers every counter's value. */
    readonly usageChannel: string;
  };
  /** The session (`handijitAuth` of `@handijitcom/subscription/main`). */
  readonly auth: AuthOptions;
  /** The subscription's settings beside the product and the session. */
  readonly subscription?: Omit<SubscriptionOptions, "product" | "auth">;
  /** The build target's test hooks: honours `--handijit-app-data` (`applyTestDataSwitch`). */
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
  readonly subscription: Subscription;
  readonly auth: Auth;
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
 * backups}`, ORTAK section 1), the data process in Electron's utility process, the session and the
 * subscription (add-ons read once at start: a newly bought add-on asks for a restart), the trial's
 * guard in front of every page call, the backup with its automatic job and the program's jobs on
 * app-kit's scheduler, the backup at close, the tray, the updater hook, then the window. The quit
 * waits for the scheduler, the backup at close and the data process. Resolves null when another
 * instance already runs.
 */
const startProgram = async (
  options: ProgramOptions
): Promise<Program | null> => {
  const { name, product, paths } = options;
  const timeZone = options.timeZone ?? "Europe/Istanbul";
  applyTestDataSwitch(options.testHooks === true);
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
    readonly backup: ReturnType<typeof createProgramBackup>;
    readonly scheduler: Scheduler;
  };
  let parts: Parts | null = null;
  const ready = (): Parts => parts as Parts;

  const auth = createAuth(options.auth);
  const subscription = createSubscription({
    product,
    auth,
    ...options.subscription,
  });
  const guard = createProgramGuard({
    license: subscription,
    counters: options.trial.counters,
    writes: options.writeChannels,
    ...(options.trial.rules === undefined
      ? {}
      : { rules: options.trial.rules }),
    usage: async () => {
      const answer = await data.request<unknown>({
        type: "op",
        channel: options.trial.usageChannel,
        input: {},
        actorId: null,
      });
      return countsOf(answer);
    },
  });
  let addons: string[] = [];
  const restart = (): void => {
    app.relaunch();
    app.quit();
  };

  const context = await startApp({
    contract: PROGRAM_IPC_CONTRACT,
    rendererRoot: paths.renderer,
    window: { preload: paths.preload, width: 1280, height: 800, title: name },
    handlers: (started) => ({
      ...auth.handlers,
      ...createProgramHandlers({
        data,
        backup: () => ready().backup.service,
        settings: () => ready().settings,
        info: () => ({ name, product, version: app.getVersion(), addons }),
        channels: new Set(options.channels),
        guard,
        dialog,
        window: () => started.showWindow(),
        restart,
      }),
    }),
    beforeWindow: async (started) => {
      logger = started.logger;
      const [settings, jobs] = await Promise.all([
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
      parts = { settings, backup, scheduler };

      auth.attach(started);
      registerSubscriptionIpc({ subscription, policy: started.policy });
      await subscription.start();
      const isAddonEnabled = createAddonPredicate(subscription.license());
      addons = [...(subscription.license()?.claims.addons ?? [])].filter(
        isAddonEnabled
      );
      await data.whenReady();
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
    subscription,
    auth,
  };
};

export type { Program, ProgramContext, ProgramOptions };
export { PROGRAM_IPC_CONTRACT, startProgram };
