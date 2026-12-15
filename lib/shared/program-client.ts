/** A backup file as a page lists it (its path stays in main). */
type ProgramBackupEntry = {
  readonly fileName: string;
  readonly kind: "automatic" | "manual" | "before-restore" | "before-reset";
  readonly size: number;
  readonly createdAt: number;
};

/** The backup settings a page edits (ORTAK section 12). */
type ProgramBackupSettings = {
  readonly autoEnabled: boolean;
  readonly keepAuto: number;
  readonly extraFolder: string | null;
  readonly lastAutoAt: number | null;
  readonly extraFolderError: string | null;
};

/** One trial counter with a limit, as the trial's corner shows it. */
type ProgramTrialLine = {
  readonly key: string;
  readonly label: string;
  readonly used: number;
  readonly max: number;
};

/** The program as main started it. */
type ProgramInfo = {
  readonly name: string;
  readonly product: string;
  readonly version: string;
  readonly addons: readonly string[];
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

  constructor(refusal: ProgramRefusal) {
    super(refusal.message);
    this.name = "ProgramRefusalError";
    this.code = refusal.code;
    this.fields = refusal.fields ?? [];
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

/** The page's `window.desktop`, as `@handijitcom/electron`'s preload exposes it. */
type ProgramBridge = {
  readonly invoke: (channel: string, input?: unknown) => Promise<unknown>;
};

/** The page's calls of a program's main. */
type ProgramClient = {
  /** An operation of the data process, through main's channel list and trial guard. */
  readonly call: <T>(
    channel: string,
    input?: unknown
  ) => Promise<ProgramAnswer<T>>;
  /** `call`, its refusal thrown as a `ProgramRefusalError`. */
  readonly run: <T>(channel: string, input?: unknown) => Promise<T>;
  /** The optional features turned on (Ayarlar > Özellikler); null until any was switched. */
  readonly features: {
    readonly list: () => Promise<readonly string[] | null>;
    readonly set: (id: string, isOn: boolean) => Promise<readonly string[]>;
  };
  /** What this user has seen and closed (a start checklist, a tip, the news of a version). */
  readonly seen: {
    readonly list: () => Promise<readonly string[]>;
    readonly mark: (key: string) => Promise<readonly string[]>;
  };
  readonly info: () => Promise<ProgramInfo>;
  readonly trial: () => Promise<readonly ProgramTrialLine[]>;
  readonly restart: () => Promise<boolean>;
  readonly backups: {
    readonly list: () => Promise<readonly ProgramBackupEntry[]>;
    readonly create: () => Promise<ProgramBackupEntry>;
    /** Restores the named backup, or one the user picks in the system dialog. */
    readonly restore: (
      fileName?: string
    ) => Promise<{ readonly restored: boolean }>;
    readonly settings: () => Promise<ProgramBackupSettings>;
    readonly saveSettings: (patch: {
      readonly autoEnabled?: boolean;
      readonly keepAuto?: number;
      readonly extraFolder?: null;
    }) => Promise<ProgramBackupSettings>;
    readonly chooseFolder: () => Promise<ProgramBackupSettings>;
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
  const call = async <T>(channel: string, input?: unknown) =>
    valueOf<T>(await invoke("program:invoke", { channel, input }));
  return {
    call,
    run: async <T>(channel: string, input?: unknown) => {
      const answer = await call<T>(channel, input);
      if (isRefusal(answer)) throw new ProgramRefusalError(answer);
      return answer;
    },
    features: {
      list: () => invoke("program:features"),
      set: (id, isOn) => invoke("program:set-feature", { id, isOn }),
    },
    seen: {
      list: () => invoke("program:seen"),
      mark: (key) => invoke("program:mark-seen", { key }),
    },
    info: () => invoke("program:info"),
    trial: () => invoke("program:trial"),
    restart: () => invoke("program:restart"),
    backups: {
      list: () => invoke("backup:list"),
      create: () => invoke("backup:create"),
      restore: (fileName) =>
        invoke("backup:restore", fileName === undefined ? {} : { fileName }),
      settings: () => invoke("backup:settings"),
      saveSettings: (patch) => invoke("backup:save-settings", patch),
      chooseFolder: () => invoke("backup:choose-folder"),
    },
    documents: {
      print: (document) => invoke("document:print", document),
      savePdf: (document) => invoke("document:save-pdf", document),
      preview: async (html) =>
        (await invoke<{ url: string }>("document:preview", { html })).url,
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
  ProgramInfo,
  ProgramTrialLine,
};
export {
  createProgramClient,
  fieldError,
  isRefusal as isProgramRefusal,
  ProgramRefusalError,
};
