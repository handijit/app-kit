import { basename, join } from "node:path";

import type { BackupEntry, BackupService } from "@handijitcom/data/node";
import type { Handlers } from "@handijitcom/electron/main";
import type { z } from "zod";

import type {
  backupSettingsSchema,
  PROGRAM_CONTRACT,
} from "./program-contract";
import type { ProgramGuard } from "./program-guard";

/** The document channels, whose handlers are `createDocumentHandlers`. */
type DocumentChannel =
  "document:print" | "document:save-pdf" | "document:preview";

type BackupSettingsValue = z.infer<typeof backupSettingsSchema>;

/** The part of Electron's `dialog` the handlers use. */
type DialogLike<Window> = {
  readonly showOpenDialog: (
    window: Window,
    options: {
      title: string;
      filters?: { name: string; extensions: string[] }[];
      properties: ("openFile" | "openDirectory" | "createDirectory")[];
    }
  ) => Promise<{ canceled: boolean; filePaths: string[] }>;
};

/** What the handlers reach; the backup and its settings open once the app is ready. */
type ProgramHandlersOptions<Window> = {
  readonly data: {
    readonly request: <T>(request: {
      type: "op";
      channel: string;
      input?: unknown;
      actorId: null;
    }) => Promise<T>;
  };
  readonly backup: () => BackupService<Record<string, unknown>>;
  readonly settings: () => {
    readonly get: () => BackupSettingsValue;
    readonly set: (
      patch: Partial<BackupSettingsValue>
    ) => Promise<BackupSettingsValue>;
  };
  /** The company's feature switches and the user's seen marks (settings stores). */
  readonly features: () => {
    readonly get: () => { features: string[] | null };
    readonly set: (patch: { features: string[] }) => Promise<unknown>;
  };
  /**
   * The features on before any was switched (2.4.3): the one source of the defaults, so a switch
   * on a fresh install builds on them instead of on nothing. Default none.
   */
  readonly defaultFeatures?: readonly string[];
  readonly seen: () => {
    readonly get: () => { seen: string[] };
    readonly set: (patch: { seen: string[] }) => Promise<unknown>;
  };
  readonly info: () => {
    name: string;
    product: string;
    version: string;
    addons: string[];
  };
  /** The data process's channels a page may call. */
  readonly channels: ReadonlySet<string>;
  readonly guard: ProgramGuard;
  readonly dialog: DialogLike<Window>;
  readonly window: () => Window;
  readonly restart: () => void;
};

/** A data process's refusal as an answer: its code, its sentence and its fields; null for a fault. */
const refusalOf = (error: unknown) => {
  if (!(error instanceof Error)) return null;
  const { code, fields } = error as Error & {
    code?: unknown;
    fields?: unknown;
  };
  if (typeof code !== "string") return null;
  return {
    ok: false as const,
    code,
    message: error.message,
    fields: Array.isArray(fields) ? fields : [],
  };
};

const entryOf = ({ fileName, kind, size, createdAt }: BackupEntry) => ({
  fileName,
  kind,
  size,
  createdAt,
});

/**
 * Main's handlers of `PROGRAM_CONTRACT`: a page's operation passed on to the data process (only
 * a channel of the program's list: another is refused `FORBIDDEN`, reason `channelUnknown`; a
 * write past the trial's guard), the identity, the trial's use, the restart, the backup and its
 * settings. Files are chosen in the system's dialogs; their paths stay in main.
 */
const createProgramHandlers = <Window>({
  data,
  backup,
  settings,
  features,
  defaultFeatures = [],
  seen,
  info,
  channels,
  guard,
  dialog,
  window,
  restart,
}: ProgramHandlersOptions<Window>): Omit<
  Handlers<typeof PROGRAM_CONTRACT>,
  DocumentChannel
> => ({
  "program:invoke": async ({ channel, input }) => {
    if (!channels.has(channel))
      return {
        ok: false,
        code: "FORBIDDEN",
        message: "Bu işlem bu programda yok.",
        fields: [],
        details: { reason: "channelUnknown", channel },
      };
    const refused = await guard.check(channel, input);
    if (refused !== null) return refused;
    try {
      return await data.request({
        type: "op",
        channel,
        input: await guard.limitImport(channel, input),
        actorId: null,
      });
    } catch (error) {
      // The data process's refusal (a `ServiceError`: a field check, a version conflict) is an
      // answer the page shows; anything else is a fault.
      const refusal = refusalOf(error);
      if (refusal === null) throw error;
      return refusal;
    }
  },
  "program:info": () => info(),
  // The features in force: the stored switches, or the defaults until one was switched.
  "program:features": () => features().get().features ?? [...defaultFeatures],
  "program:set-feature": async ({ id, isOn }) => {
    const current = features().get().features ?? [...defaultFeatures];
    const next = isOn
      ? [...new Set([...current, id])]
      : current.filter((feature) => feature !== id);
    await features().set({ features: next });
    return next;
  },
  "program:seen": () => seen().get().seen,
  "program:mark-seen": async ({ key }) => {
    const next = [...new Set([...seen().get().seen, key])];
    await seen().set({ seen: next });
    return next;
  },
  "program:trial": () => guard.usage(),
  "program:restart": () => {
    restart();
    return true;
  },
  "backup:list": async () => (await backup().list()).map(entryOf),
  "backup:create": async () => entryOf(await backup().create("manual")),
  "backup:restore": async ({ fileName }) => {
    let path: string | null;
    if (fileName === undefined) {
      const chosen = await dialog.showOpenDialog(window(), {
        title: "Geri yüklenecek yedeği seçin",
        filters: [{ name: "Yedek", extensions: ["zip"] }],
        properties: ["openFile"],
      });
      path = chosen.canceled ? null : (chosen.filePaths[0] ?? null);
    } else path = join(backup().directory, basename(fileName));
    if (path === null) return { restored: false };
    await backup().restore(path);
    return { restored: true };
  },
  "backup:settings": () => settings().get(),
  "backup:save-settings": (patch) => settings().set(patch),
  "backup:choose-folder": async () => {
    const chosen = await dialog.showOpenDialog(window(), {
      title: "Yedeğin kopyalanacağı ikinci klasörü seçin",
      properties: ["openDirectory", "createDirectory"],
    });
    const folder = chosen.canceled ? undefined : chosen.filePaths[0];
    return folder === undefined
      ? settings().get()
      : settings().set({ extraFolder: folder, extraFolderError: null });
  },
});

export type { DialogLike, ProgramHandlersOptions };
export { createProgramHandlers };
