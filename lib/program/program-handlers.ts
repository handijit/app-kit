import { existsSync } from "node:fs";
import { basename, join } from "node:path";

import { DataError } from "@handijitcom/data";
import type { DataKey } from "@handijitcom/data";
import type { BackupEntry, BackupService } from "@handijitcom/data/node";
import type { Handlers } from "@handijitcom/electron/main";
import type { z } from "zod";

import type {
  backupSettingsSchema,
  PROGRAM_CONTRACT,
} from "./program-contract";
import type { ProgramEncryption } from "./program-encryption";
import type { EncryptionChannel } from "./program-opening";
import type { OutputChannel } from "./program-outputs";
import { isFaultCode, refusalOf } from "./refusal-of";
import type { ProgramGuard } from "./program-guard";

/**
 * The channels whose handlers are elsewhere: the documents' (`createDocumentHandlers`),
 * WhatsApp's (`createWhatsAppHandlers`), the text size's (`createProgramTextSize`), the
 * erasure's (`createEraseHandlers`), the unsaved work's (`createLeaveQuestion`), the outputs' (`createOutputHandlers`) and the encrypted
 * file's key's (`createProgramEncryption`).
 */
type DocumentChannel =
  | "document:print"
  | "document:save-pdf"
  | "document:preview"
  | "external:whatsapp"
  | "program:unsaved"
  | "program:text-size"
  | "program:set-text-size"
  | "backup:erase-all"
  | "backup:erase-summary"
  | EncryptionChannel
  | OutputChannel;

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
  /** The user's seen marks (a settings store). */
  readonly seen: () => {
    readonly get: () => { seen: string[] };
    readonly set: (patch: { seen: string[] }) => Promise<unknown>;
  };
  readonly info: () => {
    name: string;
    product: string;
    version: string;
  };
  /** The data process's channels a page may call. */
  readonly channels: ReadonlySet<string>;
  readonly guard: ProgramGuard;
  readonly dialog: DialogLike<Window>;
  readonly window: () => Window;
  /** Whether the data file is damaged (7.6): only then `backup:start-over` empties it. */
  readonly isDamaged?: () => Promise<boolean>;
  /** Runs after a restore (7.6): what every start does to the data it finds. */
  readonly onRestored?: () => Promise<void>;
  /**
   * An encrypted program (7.5): a restore says when who was destroyed since is not known.
   * `isSound`: whether the data being replaced can be read. `lost`: the way back where the file is
   * damaged and this computer has no key (7.10).
   */
  readonly encryption?: {
    readonly isSound: () => Promise<boolean>;
    readonly lost?: Pick<
      ProgramEncryption,
      "isKeyMissing" | "adopt" | "startOver"
    >;
  };
};

/** `FIRST_RUN_SEEN` of `/program-react`: the mark that the first start's screen was passed. */
const FIRST_RUN_MARK = "first-run";

const entryOf = ({
  fileName,
  kind,
  size,
  createdAt,
  missing,
}: BackupEntry) => ({
  fileName,
  kind,
  size,
  createdAt,
  ...(missing === undefined ? {} : { missing: [...missing] }),
});

/** A refusal with a sentence for the user; a fault is thrown on. */
const refusalOrThrow = (error: unknown): { code: string; message: string } => {
  if (!(error instanceof DataError) || isFaultCode(error.code)) throw error;
  return { code: error.code, message: error.message };
};

/**
 * Main's handlers of `PROGRAM_CONTRACT`: a page's operation passed on to the data process (only
 * a channel of the program's list: another is refused `FORBIDDEN`, reason `channelUnknown`; a
 * write past the license's guard), the identity, the backup and its settings. Files are chosen in the system's dialogs; their paths stay in main.
 */
const createProgramHandlers = <Window>({
  data,
  backup,
  settings,
  seen,
  info,
  channels,
  guard,
  dialog,
  window,
  isDamaged = () => Promise.resolve(false),
  onRestored,
  encryption,
}: ProgramHandlersOptions<Window>): Omit<
  Handlers<typeof PROGRAM_CONTRACT>,
  DocumentChannel
> => {
  /** The seen mark being written. */
  let marking: Promise<unknown> = Promise.resolve();
  /** The backup whose recovery code is asked for: its path stays in main. */
  let asked: string | null = null;
  const keyless = () => {
    const lost = encryption?.lost;
    return lost?.isKeyMissing() === true ? lost : null;
  };
  /** Empty data is a first start again: the company's name, which documents carry, is asked. */
  const empty = async (): Promise<void> => {
    await backup().reset();
    await seen().set({
      seen: seen()
        .get()
        .seen.filter((mark) => mark !== FIRST_RUN_MARK),
    });
  };
  /** Where the sound backups are: one may be in the second folder only. */
  const sound = new Map<string, string>();
  const pathOf = (fileName: string): string => {
    const name = basename(fileName);
    const found = sound.get(name);
    return found !== undefined && existsSync(found)
      ? found
      : join(backup().directory, name);
  };
  return {
    "program:invoke": async ({ channel, input }) => {
      if (!channels.has(channel))
        return {
          ok: false,
          code: "FORBIDDEN",
          message: "Bu işlem bu programda yok.",
          fields: [],
          details: { reason: "channelUnknown", channel },
        };
      const refused = guard.check(channel);
      if (refused !== null) return refused;
      try {
        return await data.request({
          type: "op",
          channel,
          input,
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
    "program:seen": () => seen().get().seen,
    "program:mark-seen": async ({ key }) => {
      // One after another: two marks at once would each be written over the list without the other.
      const marked = marking.then(async () => {
        const next = [...new Set([...seen().get().seen, key])];
        await seen().set({ seen: next });
        return next;
      });
      marking = marked.catch(() => undefined);
      return marked;
    },
    "backup:list": async () => (await backup().list()).map(entryOf),
    "backup:sound": async () => {
      const entries = await backup().listSound();
      for (const { fileName, path } of entries) sound.set(fileName, path);
      return entries.map(entryOf);
    },
    "backup:create": async () => {
      try {
        return entryOf(await backup().create("manual"));
      } catch (error) {
        return { ok: false as const, ...refusalOrThrow(error) };
      }
    },
    "backup:start-over": async () => {
      const lost = keyless();
      if (lost !== null) {
        await lost.startOver(empty);
        return { started: true };
      }
      if (!(await isDamaged())) return { started: false };
      try {
        await empty();
      } catch (error) {
        return { started: false, refusal: refusalOrThrow(error) };
      }
      return { started: true };
    },
    "backup:restore": async ({ fileName, recoveryCode }) => {
      let path: string | null;
      if (recoveryCode !== undefined) path = asked;
      else if (fileName === undefined) {
        const chosen = await dialog.showOpenDialog(window(), {
          title: "Geri yüklenecek yedeği seçin",
          filters: [{ name: "Yedek", extensions: ["zip"] }],
          properties: ["openFile"],
        });
        path = chosen.canceled ? null : (chosen.filePaths[0] ?? null);
      } else path = pathOf(fileName);
      if (path === null) return { restored: false };
      const code = recoveryCode === undefined ? {} : { recoveryCode };
      const lost = keyless();
      // Without a key the data process still waits to be opened: it is asked nothing.
      const isSound = lost === null ? await encryption?.isSound() : false;
      let missing: readonly string[];
      try {
        // Read before the restore: its own safety copy may push an old backup out of the folder.
        const found = await backup().inspect(path, code);
        ({ missing } = found);
        // Its code brought the key: this computer's from now on, so the restore can write.
        await lost?.adopt(found.dataKey as DataKey);
        await backup().restore(path, code);
      } catch (error) {
        const refusal = refusalOrThrow(error);
        asked = refusal.code.startsWith("RECOVERY_CODE_") ? path : null;
        return { restored: false, refusal };
      }
      asked = null;
      await onRestored?.();
      return {
        restored: true,
        ...(missing.length === 0 ? {} : { missing: [...missing] }),
        // Only this computer's own sound data knows who was destroyed after the backup.
        ...(encryption === undefined
          ? {}
          : { areDisposalsUnknown: !isSound || recoveryCode !== undefined }),
      };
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
  };
};

export type { DialogLike, ProgramHandlersOptions };
export { createProgramHandlers };
