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

/** Whether an operation's answer is a refusal. */
const isRefusal = (answer: unknown): answer is ProgramRefusal =>
  typeof answer === "object" &&
  answer !== null &&
  (answer as { ok?: unknown }).ok === false &&
  typeof (answer as { message?: unknown }).message === "string";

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
  return {
    call: async (channel, input) =>
      valueOf(await invoke("program:invoke", { channel, input })),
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
  };
};

export type {
  ProgramAnswer,
  ProgramRefusal,
  ProgramBackupEntry,
  ProgramBackupSettings,
  ProgramBridge,
  ProgramClient,
  ProgramInfo,
  ProgramTrialLine,
};
export { createProgramClient, isRefusal as isProgramRefusal };
