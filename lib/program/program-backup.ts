import type { Job } from "@handijitcom/app-kit/main";
import { createBackupService } from "@handijitcom/data/node";
import type {
  BackupEntry,
  BackupService,
  BackupServiceOptions,
  BackupSettings,
  DataRequester,
} from "@handijitcom/data/node";

/** What a program's backup is made of. */
type ProgramBackupOptions = {
  /** The data client: its copy, restore and attachment names. */
  readonly data: DataRequester;
  /** The company's backups folder. */
  readonly directory: string;
  /** Who takes the backups; a backup of another program is refused. */
  readonly program: {
    readonly slug: string;
    readonly productName: string;
    readonly version: string;
  };
  /** The company's backup settings (a settings store in its folder). */
  readonly settings: {
    readonly get: () => Readonly<BackupSettings>;
    readonly set: (patch: Partial<BackupSettings>) => Promise<unknown>;
  };
  /** The folder of the files packed with the database; without it they are named as missing. */
  readonly attachments?: BackupServiceOptions<
    Record<string, unknown>
  >["attachments"];
  /** The key of an encrypted data file (7.5): every part of a backup is then encrypted. */
  readonly dataKey?: BackupServiceOptions<Record<string, unknown>>["dataKey"];
  readonly onError: (cause: unknown) => void;
  readonly now?: () => number;
};

/** A program's backup: the service, its scheduled job and the backup at close. */
type ProgramBackup = {
  readonly service: BackupService<Record<string, unknown>>;
  /** The automatic backup, for app-kit's scheduler. */
  readonly job: Job;
  /** The backup at close: one automatic backup when they are on; never throws. */
  readonly atClose: () => Promise<BackupEntry | null>;
  /**
   * 8.16: runs `wipe` once a `before-reset` backup is written; no backup, no `wipe`. Answers the
   * files the backup could not take: with some and `areMissingAccepted` false nothing is wiped. No
   * other backup or restore runs meanwhile.
   */
  readonly erase: (
    areMissingAccepted: boolean,
    wipe: () => Promise<void>
  ) => Promise<readonly string[]>;
};

/** The automatic backup's job id. */
const BACKUP_JOB_ID = "transfer.backup.auto";

/**
 * A program's backup (ORTAK section 12): `@handijitcom/data`'s one-file zip backup, the
 * automatic backup on app-kit's scheduler (looked at hourly, taken once the last is 20 hours old)
 * and at close. Backups stay on the user's computer (the data folder and an optional second
 * folder). Backups, restores and resets run one at a time: two that overlap would write
 * over each other's snapshot.
 */
const createProgramBackup = ({
  data,
  directory,
  program,
  settings,
  attachments,
  dataKey,
  onError,
  now,
}: ProgramBackupOptions): ProgramBackup => {
  const raw = createBackupService<Record<string, unknown>>({
    data,
    backupDirectory: directory,
    program,
    extension: "zip",
    settings,
    ...(attachments === undefined ? {} : { attachments }),
    ...(dataKey === undefined ? {} : { dataKey }),
    ...(now === undefined ? {} : { now }),
  });
  let last: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = last.then(work, work);
    last = run.catch(() => undefined);
    return run;
  };
  const service: BackupService<Record<string, unknown>> = {
    ...raw,
    create: (kind, targetPath) => serial(() => raw.create(kind, targetPath)),
    listSound: (limit) => serial(() => raw.listSound(limit)),
    restore: (path, options) => serial(() => raw.restore(path, options)),
    reset: () => serial(() => raw.reset()),
    runAutomatic: () => serial(() => raw.runAutomatic()),
  };
  return {
    service,
    erase: (areMissingAccepted, wipe) =>
      serial(async () => {
        const { missing = [] } = await raw.create("before-reset");
        if (missing.length === 0 || areMissingAccepted) await wipe();
        return missing;
      }),
    job: {
      id: BACKUP_JOB_ID,
      label: "Otomatik yedek",
      schedule: { kind: "every", minutes: 60 },
      runAtStart: true,
      isEnabled: () => settings.get().autoEnabled,
      run: () => service.runAutomatic(),
    },
    atClose: async () => {
      if (!settings.get().autoEnabled) return null;
      try {
        return await service.create("automatic");
      } catch (cause) {
        onError(cause);
        return null;
      }
    },
  };
};

export type { ProgramBackup, ProgramBackupOptions };
export { BACKUP_JOB_ID, createProgramBackup };
