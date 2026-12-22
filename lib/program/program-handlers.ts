import { basename, join } from "node:path";

import { DataError } from "@handijitcom/data";
import type { BackupEntry, BackupService } from "@handijitcom/data/node";
import type { Handlers } from "@handijitcom/electron/main";
import type { z } from "zod";

import type {
  backupSettingsSchema,
  PROGRAM_CONTRACT,
} from "./program-contract";
import type { EncryptionChannel } from "./program-encryption";
import type { OutputChannel } from "./program-outputs";
import { refusalOf } from "./refusal-of";
import type { ProgramGuard } from "./program-guard";

/**
 * The channels whose handlers are elsewhere: the documents' (`createDocumentHandlers`),
 * WhatsApp's (`createWhatsAppHandlers`), the outputs' (`createOutputHandlers`) and the encrypted
 * file's key's (`createProgramEncryption`).
 */
type DocumentChannel =
  | "document:print"
  | "document:save-pdf"
  | "document:preview"
  | "external:whatsapp"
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
  /**
   * An encrypted program (7.5): a restore answers why it was refused, asks for the recovery code
   * of another computer's backup, and says when who was destroyed since is not known. `isSound`:
   * whether the data being replaced can be read.
   */
  readonly encryption?: { readonly isSound: () => Promise<boolean> };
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
  encryption,
}: ProgramHandlersOptions<Window>): Omit<
  Handlers<typeof PROGRAM_CONTRACT>,
  DocumentChannel
> => {
  /** The backup whose recovery code is asked for: its path stays in main. */
  let asked: string | null = null;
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
      const next = [...new Set([...seen().get().seen, key])];
      await seen().set({ seen: next });
      return next;
    },
    "backup:list": async () => (await backup().list()).map(entryOf),
    "backup:create": async () => entryOf(await backup().create("manual")),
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
      } else path = join(backup().directory, basename(fileName));
      if (path === null) return { restored: false };
      if (encryption === undefined) {
        await backup().restore(path);
        return { restored: true };
      }
      const isSound = await encryption.isSound();
      try {
        await backup().restore(
          path,
          recoveryCode === undefined ? {} : { recoveryCode }
        );
      } catch (error) {
        // A failure without a code of its own has a text for developers.
        if (!(error instanceof DataError) || error.code === "DATA_ERROR")
          throw error;
        const { code, message } = error;
        asked = code.startsWith("RECOVERY_CODE_") ? path : null;
        return { restored: false, refusal: { code, message } };
      }
      asked = null;
      return {
        restored: true,
        // Only this computer's own sound data knows who was destroyed after the backup.
        areDisposalsUnknown: !isSound || recoveryCode !== undefined,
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
