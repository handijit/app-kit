import { pageRequests } from "./in-flight";
import type { TextSize } from "./text-size";

/** A backup file as a page lists it (its path stays in main). */
type ProgramBackupEntry = {
  readonly fileName: string;
  readonly kind: "automatic" | "manual" | "before-restore" | "before-reset";
  readonly size: number;
  readonly createdAt: number;
  /** 7.6: the files the data refers to that this backup could not take, by the user's names. */
  readonly missing?: readonly string[];
};

/** The backup settings a page edits (ORTAK section 12). */
type ProgramBackupSettings = {
  readonly autoEnabled: boolean;
  readonly keepAuto: number;
  readonly extraFolder: string | null;
  readonly lastAutoAt: number | null;
  readonly extraFolderError: string | null;
  /** 7.6: the files the last backup could not take; none: empty. */
  readonly missing?: readonly string[];
};

/** The program as main started it. */
type ProgramInfo = {
  readonly name: string;
  readonly product: string;
  readonly version: string;
};

/** An operation's refusal: why it did not happen, in the words the user reads. */
type ProgramRefusal = {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
  readonly fields?: readonly { field: string; message: string }[];
  readonly details?: Readonly<Record<string, unknown>>;
};

/** An operation's answer: the data process's value, or a refusal. */
type ProgramAnswer<T> = T | ProgramRefusal;

/** A refused operation as an error: its code, the sentence the user reads, the fields it names. */
class ProgramRefusalError extends Error {
  readonly code: string;
  readonly fields: readonly {
    readonly field: string;
    readonly message: string;
  }[];
  /** What the refusal says beside its sentence (the record in the way, its reason); empty if nothing. */
  readonly details: Readonly<Record<string, unknown>>;

  constructor(refusal: ProgramRefusal) {
    super(refusal.message);
    this.name = "ProgramRefusalError";
    this.code = refusal.code;
    this.fields = refusal.fields ?? [];
    this.details = refusal.details ?? {};
  }
}

/** The sentence a refusal gives one field (under it in a form), if any. */
const fieldError = (error: unknown, field: string): string | undefined =>
  error instanceof ProgramRefusalError
    ? error.fields.find((issue) => issue.field === field)?.message
    : undefined;

/** Whether an operation's answer is a refusal. */
const isRefusal = (answer: unknown): answer is ProgramRefusal =>
  typeof answer === "object" &&
  answer !== null &&
  (answer as { ok?: unknown }).ok === false &&
  typeof (answer as { message?: unknown }).message === "string";

/** A document to print or save (doc-template's HTML), its page in millimetres (A4 unless given). */
type ProgramDocument = {
  readonly html: string;
  readonly title: string;
  readonly widthMm?: number;
  readonly heightMm?: number;
};

/**
 * How WhatsApp opened (7.1): in its application (`app`), at wa.me in the browser (`web`), or not
 * (`null`, with the sentence the page shows).
 */
type ProgramWhatsAppAnswer = {
  readonly opened: "app" | "web" | null;
  readonly error: string | null;
};

/** An output of a record as main renders or saves it (`outputs.render`, `outputs.excel`). */
type ProgramOutputItem = {
  readonly output: string;
  readonly record: string;
  readonly layout?: string;
  readonly params?: Readonly<Record<string, unknown>>;
};

/** A rendered document, ready to show and print; a roll has no height of its own. */
type ProgramPrintable = {
  readonly html: string;
  readonly title: string;
  /** What its PDF is called; default the title. */
  readonly fileName?: string;
  readonly widthMm: number;
  readonly heightMm?: number;
};

/** A file the user saved: its name (null: cancelled or not written) and why it was not. */
type ProgramSavedFile = {
  readonly fileName: string | null;
  readonly error: string | null;
};

/** A text file the user picked: `fileName` null when cancelled, `text` null when it was not read. */
type ProgramTextFile = ProgramSavedFile & { readonly text: string | null };

/** A spreadsheet the user picked, as its cells cross to the page. */
type ProgramSheets = ProgramSavedFile & {
  readonly sheets: readonly {
    readonly name: string;
    readonly rows: readonly (readonly (string | number | boolean | null)[])[];
  }[];
};

/**
 * Where a program's data stands: `off` data that is not encrypted and open; `ready` encrypted data
 * that is open (7.5); `new-code` the recovery code to show and print, the data not open yet; `needs-code`
 * data this computer's key does not open; `failed` why the data, encrypted or not (7.6), did not open.
 */
type ProgramEncryptionState =
  | { readonly status: "off" }
  | {
      readonly status: "ready";
      /** The computer's memory may not suffice for a file this large. */
      readonly isMemoryLow: boolean;
      /**
       * How full the data is of the largest size it may have (8.9), once it is 80 percent or more;
       * `monthsLeft` at the pace of the last 90 days, null when that says nothing.
       */
      readonly room?: {
        readonly percent: number;
        readonly monthsLeft: number | null;
      };
    }
  | { readonly status: "new-code"; readonly recoveryCode: string }
  | { readonly status: "needs-code" }
  | {
      readonly status: "failed";
      readonly reason: "key-store" | "memory" | "damaged" | "other";
      readonly message: string;
      /** 7.10: the file is damaged and this computer has no key: a backup asks for its code. */
      readonly isKeyMissing?: true;
    };

/** An action on the key: why it was refused (null: it was not) and where things stand now. */
type ProgramEncryptionAnswer = {
  readonly error: string | null;
  readonly state: ProgramEncryptionState;
};

/** A renewed recovery code to show; null while the data is not open. */
type ProgramRecoveryCode = { readonly recoveryCode: string | null };

/** How a restore ended. */
type ProgramRestoreAnswer = {
  readonly restored: boolean;
  /** Why it did not; `RECOVERY_CODE_…` (an encrypted program) when a code is asked for. */
  readonly refusal?: { readonly code: string; readonly message: string };
  /** 7.6: the files the restored data refers to that the backup did not hold. */
  readonly missing?: readonly string[];
  /** An encrypted program: who was destroyed after the backup is not known. */
  readonly areDisposalsUnknown?: boolean;
};

/** How a start with empty data ended; the damaged file is kept aside. */
type ProgramStartOverAnswer = {
  readonly started: boolean;
  readonly refusal?: { readonly code: string; readonly message: string };
};

/** What "Tüm verileri sil" would delete. */
type ProgramEraseSummary = {
  /** Attachments: photos, documents. */
  readonly files: number;
};

/** How "Tüm verileri sil" ended. */
type ProgramEraseAnswer = {
  readonly erased: boolean;
  /** Why nothing was deleted. */
  readonly refusal?: { readonly code: string; readonly message: string };
  /** The files the backup could not take: nothing was deleted, and it is asked again. */
  readonly missing?: readonly string[];
  /** Everything went but an attachment another program held open. */
  readonly areFilesLeft?: boolean;
};

/** The page's `window.desktop`, as `@handijitcom/electron`'s preload exposes it. */
type ProgramBridge = {
  readonly invoke: (channel: string, input?: unknown) => Promise<unknown>;
  /** Listens to one of main's events (8.14, `program:changed`); returns the unsubscribe. */
  readonly on?: (
    channel: string,
    listener: (payload: unknown) => void
  ) => () => void;
};

/** The page's calls of a program's main. */
type ProgramClient = {
  /** An operation of the data process, through main's channel list and license guard. */
  readonly call: <T>(
    channel: string,
    input?: unknown
  ) => Promise<ProgramAnswer<T>>;
  /** `call`, its refusal thrown as a `ProgramRefusalError`. */
  readonly run: <T>(channel: string, input?: unknown) => Promise<T>;
  /** `call`'s answer as the data process gave it, for a record's client (`createRecordClient`). */
  readonly answer: (channel: string, input?: unknown) => Promise<unknown>;
  /** What this user has seen and closed (a start checklist, a tip, the news of a version). */
  readonly seen: {
    readonly list: () => Promise<readonly string[]>;
    readonly mark: (key: string) => Promise<readonly string[]>;
  };
  readonly info: () => Promise<ProgramInfo>;
  /** 8.1: tells main whether a screen holds unsaved changes; `ProgramFrame` calls it. */
  readonly reportUnsaved: (isUnsaved: boolean) => Promise<unknown>;
  /** 8.16: how large everything on the screen is, on this computer; printed documents keep theirs. */
  readonly textSize: {
    readonly get: () => Promise<TextSize>;
    readonly set: (size: TextSize) => Promise<TextSize>;
  };
  readonly backups: {
    readonly list: () => Promise<readonly ProgramBackupEntry[]>;
    /**
     * 7.6: the newest backups that would restore, each read whole (it takes its time), the second
     * folder's among them: what to offer when the data file is damaged.
     */
    readonly sound: () => Promise<readonly ProgramBackupEntry[]>;
    /** Takes a backup; one that could not be taken throws a `ProgramRefusalError` with the reason. */
    readonly create: () => Promise<ProgramBackupEntry>;
    /**
     * 7.6: empty data in place of a damaged file, which stays in the data folder under another
     * name. Data that opens is never touched: `started` false.
     */
    readonly startOver: () => Promise<ProgramStartOverAnswer>;
    /**
     * Restores the named backup, or one the user picks in the system dialog. With a recovery code
     * (7.5) and no name: the backup main just asked that code for.
     */
    readonly restore: (
      fileName?: string,
      recoveryCode?: string
    ) => Promise<ProgramRestoreAnswer>;
    /** 8.16: what `eraseAll` would delete. */
    readonly eraseSummary: () => Promise<ProgramEraseSummary>;
    /**
     * 8.16: deletes every record, attachment and setting after a `before-reset` backup; the page is
     * then opened anew. The license, the backups and the recovery code stay.
     */
    readonly eraseAll: (
      areMissingAccepted?: boolean
    ) => Promise<ProgramEraseAnswer>;
    readonly settings: () => Promise<ProgramBackupSettings>;
    readonly saveSettings: (patch: {
      readonly autoEnabled?: boolean;
      readonly keepAuto?: number;
      readonly extraFolder?: null;
    }) => Promise<ProgramBackupSettings>;
    readonly chooseFolder: () => Promise<ProgramBackupSettings>;
  };
  /** 7.5: the key of an encrypted data file; `state` waits until there is something to show. */
  readonly encryption: {
    readonly state: () => Promise<ProgramEncryptionState>;
    /** Says the shown code is on paper: its last letters, typed from there. */
    readonly confirmCode: (typed: string) => Promise<ProgramEncryptionAnswer>;
    /** Opens the data of another computer with the code printed there. */
    readonly unlock: (recoveryCode: string) => Promise<ProgramEncryptionAnswer>;
    readonly retry: () => Promise<ProgramEncryptionState>;
    /** A new code to show; it counts once `confirmCode` took it, the old one until then. */
    readonly renewCode: () => Promise<ProgramRecoveryCode>;
    readonly cancelRenewal: () => Promise<boolean>;
  };
  readonly documents: {
    /** The system's print dialog; `printed` false and no error: the user cancelled. */
    readonly print: (
      document: ProgramDocument
    ) => Promise<{ readonly printed: boolean; readonly error: string | null }>;
    /** The save dialog in Documents; `fileName` null and no error: the user cancelled. */
    readonly savePdf: (
      document: Omit<ProgramDocument, "title"> & {
        readonly fileName: string;
        readonly title?: string;
      }
    ) => Promise<{
      readonly fileName: string | null;
      readonly error: string | null;
    }>;
    /**
     * The preview's one-time address (2.4, `hd-doc://preview/<token>`): main serves the document
     * with its own policy, so its inline styles apply and no script of it runs.
     */
    readonly preview: (html: string) => Promise<string>;
  };
  readonly outputs: {
    /** One output's document, or several merged into one, with its record's photos. */
    readonly render: (items: readonly ProgramOutputItem[]) => Promise<{
      readonly document: ProgramPrintable | null;
      readonly error: string | null;
    }>;
    /** An output's tables written to an Excel (or CSV, `params.format`) file. */
    readonly excel: (
      item: Omit<ProgramOutputItem, "layout">
    ) => Promise<ProgramSavedFile>;
    /** The file an operation makes (an e-invoice's XML), saved where the user picks. */
    readonly saveFile: (request: {
      readonly channel: string;
      readonly input?: unknown;
      /** The save dialog's title. */
      readonly title?: string;
    }) => Promise<ProgramSavedFile>;
  };
  readonly transfer: {
    /** The records' tables in one Excel file, a sheet each; every kind unless named. */
    readonly exportExcel: (
      kinds?: readonly string[]
    ) => Promise<ProgramSavedFile>;
    /**
     * A spreadsheet the user picks, read for an import's dry run. A date cell is its day; with
     * `withTime` (8.2) a column of moments keeps its times (`2026-03-05T14:30:00`, data's `wireRows`).
     */
    readonly readSheet: (options?: {
      readonly withTime?: boolean;
    }) => Promise<ProgramSheets>;
    /**
     * 8.13: a UTF-8 text file the user picks (a calendar's .ics), at most 50 MB, read as it is without
     * its byte order mark. Only the extensions named here (without the dot) are read.
     */
    readonly readText: (options: {
      readonly extensions: readonly string[];
      /** The dialog's title. */
      readonly title?: string;
    }) => Promise<ProgramTextFile>;
  };
  readonly whatsapp: {
    /**
     * 7.1: the chat of a Turkish mobile phone opened with a ready text, which the user reads and
     * sends in WhatsApp (ORTAK section 13: the program sends nothing).
     */
    readonly open: (message: {
      readonly phone: string;
      readonly text: string;
    }) => Promise<ProgramWhatsAppAnswer>;
  };
};

/**
 * An operation's answer as the page reads it: a refusal as it is; a record's `{ ok: true, row }`
 * or `{ ok: true, value }` as its row or value; any other answer (a list's page) as it is.
 */
const valueOf = <T>(answer: unknown): ProgramAnswer<T> => {
  if (isRefusal(answer)) return answer;
  if (
    typeof answer === "object" &&
    answer !== null &&
    (answer as { ok?: unknown }).ok === true
  ) {
    const { row, value } = answer as { row?: T; value?: T };
    return (row ?? value) as T;
  }
  return answer as T;
};

/** The page's client of `startProgram`'s channels over the bridge. */
const createProgramClient = (bridge: ProgramBridge): ProgramClient => {
  const invoke = <T>(channel: string, input?: unknown): Promise<T> =>
    (input === undefined
      ? bridge.invoke(channel)
      : bridge.invoke(channel, input)) as Promise<T>;
  const answer = (channel: string, input?: unknown): Promise<unknown> =>
    pageRequests.track(invoke("program:invoke", { channel, input }));
  const call = async <T>(channel: string, input?: unknown) =>
    valueOf<T>(await answer(channel, input));
  return {
    answer,
    call,
    run: async <T>(channel: string, input?: unknown) => {
      const value = await call<T>(channel, input);
      if (isRefusal(value)) throw new ProgramRefusalError(value);
      return value;
    },
    seen: {
      list: () => invoke("program:seen"),
      mark: (key) => invoke("program:mark-seen", { key }),
    },
    info: () => invoke("program:info"),
    reportUnsaved: async (isUnsaved) =>
      invoke("program:unsaved", { isUnsaved }),
    textSize: {
      get: () => invoke("program:text-size"),
      set: (size) => invoke("program:set-text-size", { size }),
    },
    backups: {
      list: () => invoke("backup:list"),
      sound: () => invoke("backup:sound"),
      create: async () => {
        const entry =
          await invoke<ProgramAnswer<ProgramBackupEntry>>("backup:create");
        if (isRefusal(entry)) throw new ProgramRefusalError(entry);
        return entry;
      },
      startOver: () => invoke("backup:start-over"),
      restore: (fileName, recoveryCode) =>
        invoke("backup:restore", {
          ...(fileName === undefined ? {} : { fileName }),
          ...(recoveryCode === undefined ? {} : { recoveryCode }),
        }),
      eraseSummary: () => invoke("backup:erase-summary"),
      eraseAll: (areMissingAccepted = false) =>
        invoke("backup:erase-all", { areMissingAccepted }),
      settings: () => invoke("backup:settings"),
      saveSettings: (patch) => invoke("backup:save-settings", patch),
      chooseFolder: () => invoke("backup:choose-folder"),
    },
    encryption: {
      state: () => invoke("encryption:state"),
      confirmCode: (typed) => invoke("encryption:confirm-code", { typed }),
      unlock: (recoveryCode) => invoke("encryption:unlock", { recoveryCode }),
      retry: () => invoke("encryption:retry"),
      renewCode: () => invoke("encryption:renew-code"),
      cancelRenewal: () => invoke("encryption:cancel-renewal"),
    },
    documents: {
      print: (document) => invoke("document:print", document),
      savePdf: (document) => invoke("document:save-pdf", document),
      preview: async (html) =>
        (await invoke<{ url: string }>("document:preview", { html })).url,
    },
    outputs: {
      render: (items) => invoke("outputs:render", { items }),
      excel: (item) => invoke("outputs:excel", item),
      saveFile: (request) => invoke("outputs:save-file", request),
    },
    transfer: {
      exportExcel: (kinds) =>
        invoke("transfer:export-excel", kinds === undefined ? {} : { kinds }),
      readSheet: (options) =>
        options === undefined
          ? invoke("transfer:read-sheet")
          : invoke("transfer:read-sheet", options),
      readText: (options) => invoke("transfer:read-text", options),
    },
    whatsapp: {
      open: (message) => invoke("external:whatsapp", message),
    },
  };
};

export type {
  ProgramAnswer,
  ProgramDocument,
  ProgramRefusal,
  ProgramBackupEntry,
  ProgramBackupSettings,
  ProgramBridge,
  ProgramClient,
  ProgramEncryptionAnswer,
  ProgramEncryptionState,
  ProgramEraseAnswer,
  ProgramEraseSummary,
  ProgramInfo,
  ProgramOutputItem,
  ProgramPrintable,
  ProgramRecoveryCode,
  ProgramRestoreAnswer,
  ProgramSavedFile,
  ProgramSheets,
  ProgramTextFile,
  ProgramStartOverAnswer,
  ProgramWhatsAppAnswer,
};
export {
  createProgramClient,
  fieldError,
  isRefusal as isProgramRefusal,
  ProgramRefusalError,
};
