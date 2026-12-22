import { existsSync, statSync } from "node:fs";
import { totalmem } from "node:os";

import { DataError } from "@handijitcom/data";
import {
  createDataKey,
  isCorruption,
  readRecoveryEnvelope,
  renewRecoveryCode,
  resolveDataKey,
  storeDataKey,
  unwrapDataKey,
} from "@handijitcom/data/node";
import type { KeyVault } from "@handijitcom/data/node";
import type { DataCapacity, DataKey } from "@handijitcom/data";
import type {
  ProgramEncryptionAnswer,
  ProgramEncryptionState,
  ProgramRecoveryCode,
} from "@handijitcom/app-kit";
import type { Handlers } from "@handijitcom/electron/main";

import type { PROGRAM_CONTRACT } from "./program-contract";
import { OPENING_ERRORS, openingFailure } from "./program-opening";
import type { EncryptionChannel } from "./program-opening";

/** What the user reads when the key or the data cannot be opened. */
const ENCRYPTION_ERRORS = Object.freeze({
  ...OPENING_ERRORS,
  keyStore:
    "Bu bilgisayar kayıtlarınızın anahtarını güvenle saklayamıyor, bu yüzden program kayıtları açmadı. Bilgisayar anahtar için izin isterse izin verin, sonra yeniden deneyin. Sürerse bilgisayarı yeniden başlatın.",
  unreadable:
    "Kayıtlarınızın dosyası okunamadığı için kod denenemedi. Yeniden deneyin; sürerse Han Dijit'i arayın.",
  mistyped:
    "Yazdığınız karakterler kodun sonuyla aynı değil. Kâğıttaki kodu denetleyip yeniden yazın.",
});

/** How many letters of the code's end the user types to show the code is on paper. */
const CODE_END_LETTERS = 8;

const GIB = 1024 ** 3;
/**
 * The database's size in memory at its peak (a copy being written), and what the system and the
 * program take beside it: under it the user is warned before the computer runs out.
 */
const PEAK_FACTOR = 3;
const BESIDE_BYTES = 2 * GIB;
/** From here on the user is told how full the data is. */
const ROOM_PERCENT = 80;

/** Letters as the code is read from paper: case, dashes and look-alikes do not matter. */
const lettersOf = (text: string): string =>
  text
    .replace(/[\s\-–—]/g, "")
    .replace(/[ıİiIlL]/g, "1")
    .toUpperCase()
    .replaceAll("O", "0");

const sizeOf = (path: string): number =>
  existsSync(path) ? statSync(path).size : 0;

const isReadable = (dataFile: string): boolean => {
  try {
    readRecoveryEnvelope(dataFile);
    return true;
  } catch {
    return false;
  }
};

/** Whether the file has lost the envelope a code opens: only a backup brings the records back. */
const hasLostItsKey = (dataFile: string): boolean => {
  try {
    readRecoveryEnvelope(dataFile);
    return false;
  } catch (error) {
    return isCorruption(error);
  }
};

const codeOf = (error: unknown): unknown =>
  (error as { code?: unknown } | null)?.code;

type ProgramEncryptionOptions = {
  /** The operating system's key store (`createSecretStore` of `@handijitcom/electron` 2.2). */
  readonly vault: KeyVault;
  /** The encrypted data file. */
  readonly dataFile: string;
  /** Opens the data once the key is there: the company, the program's setup, its jobs. */
  readonly open: () => Promise<void>;
  /** Gives the data process the same key with its renewed recovery envelope. */
  readonly rekey: (dataKey: DataKey) => Promise<void>;
  readonly onError: (cause: unknown) => void;
  /** How full the open data is; an earlier `@handijitcom/data` (before 2.17) does not know. */
  readonly capacity?: () => Promise<DataCapacity | null | undefined>;
  /** The computer's memory in bytes; `os.totalmem()` by default. */
  readonly memory?: () => number;
};

/** An encrypted program's key from its start to its quit. */
type ProgramEncryption = {
  /** The key once the user is past the first screens; waits until then. */
  readonly key: () => Promise<DataKey>;
  /**
   * `key` for the backup service: null, not a wait, while the file is damaged and this computer
   * has no key, so that a backup can be opened with its own code.
   */
  readonly backupKey: () => Promise<DataKey | null>;
  readonly isKeyMissing: () => boolean;
  /** Keeps the key a backup's code gave as this computer's; the damaged file stays unopened. */
  readonly adopt: (dataKey: DataKey) => Promise<void>;
  /**
   * Empty data where there is no key: a new one, whose code is shown first. `empty` then puts the
   * damaged file aside; until the code is on paper nothing changes.
   */
  readonly startOver: (empty: () => Promise<unknown>) => Promise<void>;
  /** Finds the key and opens the data; the window is up already (the key store may ask). */
  readonly start: () => Promise<void>;
  /** Whether the data was opened. */
  readonly isOpen: () => boolean;
  readonly handlers: Pick<Handlers<typeof PROGRAM_CONTRACT>, EncryptionChannel>;
};

/**
 * The key of an encrypted data file as the user meets it: the recovery code shown at the first
 * start until its end is typed from the paper, asked for where this computer has no key that
 * opens the data, and renewed from Ayarlar. The code is only in this process's memory and on the
 * screen: never in a log, an error's text or a file.
 */
const createProgramEncryption = ({
  vault,
  dataFile,
  open,
  rekey,
  onError,
  capacity = () => Promise.resolve(null),
  memory = totalmem,
}: ProgramEncryptionOptions): ProgramEncryption => {
  let dataKey: DataKey | null = null;
  let isOpen = false;
  let isKeyMissing = false;
  const waiting: ((key: DataKey) => void)[] = [];
  /** A code on the screen, and what keeps it once the user has it on paper. */
  let shown: { code: string; keep: () => Promise<void> } | null = null;
  let recover: ((code: string) => Promise<DataKey>) | null = null;

  const isMemoryLow = (): boolean =>
    memory() <
    (sizeOf(dataFile) + sizeOf(`${dataFile}-gunluk`)) * PEAK_FACTOR +
      BESIDE_BYTES;

  /** What the user is told of the room left; nothing while there is plenty, or when it is not known. */
  const roomOf = async (): Promise<
    Pick<Extract<ProgramEncryptionState, { status: "ready" }>, "room">
  > => {
    try {
      const found = await capacity();
      if (!found) return {};
      const percent = Math.floor((found.bytes / found.maxBytes) * 100);
      return percent < ROOM_PERCENT
        ? {}
        : { room: { percent, monthsLeft: found.monthsLeft } };
    } catch (error) {
      onError(error);
      return {};
    }
  };

  const use = async (key: DataKey): Promise<ProgramEncryptionState> => {
    dataKey = key;
    for (const resolve of waiting.splice(0)) resolve(key);
    try {
      await open();
      isOpen = true;
      return {
        status: "ready",
        isMemoryLow: isMemoryLow(),
        ...(await roomOf()),
      };
    } catch (error) {
      const code = codeOf(error);
      if (code === "ENCRYPTION_KEY_WRONG") {
        // The data of another computer lies in this one's folder: its code brings its key.
        dataKey = null;
        recover = async (typed) => {
          const found = unwrapDataKey(readRecoveryEnvelope(dataFile), typed);
          await storeDataKey({ vault, dataKey: found });
          return found;
        };
        return { status: "needs-code" };
      }
      onError(error);
      return openingFailure(error, isMemoryLow());
    }
  };

  const find = async (): Promise<ProgramEncryptionState> => {
    isKeyMissing = false;
    try {
      const found = await resolveDataKey({ vault, dataFile });
      if (found.status === "needs-code") {
        if (hasLostItsKey(dataFile)) {
          isKeyMissing = true;
          return {
            status: "failed",
            reason: "damaged",
            message: OPENING_ERRORS.damaged,
            isKeyMissing,
          };
        }
        recover = found.recover;
        return { status: "needs-code" };
      }
      if (found.status === "created") {
        shown = {
          code: found.recoveryCode,
          keep: async () => {
            await found.confirm();
            await settle(use(found.dataKey));
          },
        };
        return { status: "new-code", recoveryCode: found.recoveryCode };
      }
      return await use(found.dataKey);
    } catch (error) {
      onError(error);
      return {
        status: "failed",
        reason: "key-store",
        message: ENCRYPTION_ERRORS.keyStore,
      };
    }
  };

  let begin!: () => void;
  /** The state the page waits for: the first one, then each one an action leads to. */
  let state = new Promise<void>((resolve) => (begin = resolve)).then(find);
  const settle = (
    next: Promise<ProgramEncryptionState>
  ): Promise<ProgramEncryptionState> => (state = next);

  const answer = async (
    error: string | null
  ): Promise<ProgramEncryptionAnswer> => ({ error, state: await state });

  /** One action at a time: a second click waits for the first one's outcome. */
  let last: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = last.then(work);
    last = run.catch(() => undefined);
    return run;
  };

  const key = (): Promise<DataKey> =>
    dataKey === null
      ? new Promise((resolve) => waiting.push(resolve))
      : Promise.resolve(dataKey);
  /** Keeps a key where there was none, and tries the file with it. */
  const keep = async (
    found: DataKey,
    then: () => Promise<ProgramEncryptionState>
  ): Promise<void> => {
    await storeDataKey({ vault, dataKey: found });
    isKeyMissing = false;
    await settle(then());
  };

  return {
    key,
    backupKey: () => (isKeyMissing ? Promise.resolve(null) : key()),
    isKeyMissing: () => isKeyMissing,
    adopt: (found) =>
      serial(async () => {
        try {
          await keep(found, () => use(found));
        } catch (error) {
          onError(error);
          throw new DataError(
            ENCRYPTION_ERRORS.keyStore,
            "ENCRYPTION_KEY_NOT_STORED"
          );
        }
      }),
    startOver: (empty) =>
      serial(async () => {
        const created = createDataKey();
        const over = async (): Promise<ProgramEncryptionState> => {
          const first = await use(created.dataKey);
          if (first.status === "ready") return first;
          try {
            await empty();
          } catch (error) {
            onError(error);
            return first;
          }
          return use(created.dataKey);
        };
        shown = {
          code: created.recoveryCode,
          keep: () => keep(created.dataKey, over),
        };
        await settle(
          Promise.resolve({
            status: "new-code",
            recoveryCode: created.recoveryCode,
          })
        );
      }),
    start: async () => {
      begin();
      await state;
    },
    isOpen: () => isOpen,
    handlers: {
      "encryption:state": () => state,
      "encryption:confirm-code": ({ typed }) =>
        serial(async () => {
          const current = shown;
          if (current === null) return answer(null);
          if (
            lettersOf(typed) !==
            lettersOf(current.code).slice(-CODE_END_LETTERS)
          )
            return answer(ENCRYPTION_ERRORS.mistyped);
          try {
            await current.keep();
          } catch (error) {
            onError(error);
            return answer(ENCRYPTION_ERRORS.keyStore);
          }
          shown = null;
          return answer(null);
        }),
      "encryption:unlock": ({ recoveryCode }) =>
        serial(async () => {
          if (recover === null) return answer(null);
          let found: DataKey;
          try {
            found = await recover(recoveryCode);
          } catch (error) {
            // A refusal of the code itself says what to do; anything else is the key store's.
            if (/^RECOVERY_CODE_/.test(String(codeOf(error))))
              return answer((error as Error).message);
            onError(error);
            return answer(
              isReadable(dataFile)
                ? ENCRYPTION_ERRORS.keyStore
                : ENCRYPTION_ERRORS.unreadable
            );
          }
          recover = null;
          await settle(use(found));
          return answer(null);
        }),
      "encryption:retry": () =>
        serial(async () => {
          if (!isOpen && shown === null)
            await settle(dataKey === null ? find() : use(dataKey));
          return state;
        }),
      "encryption:renew-code": () =>
        serial(async (): Promise<ProgramRecoveryCode> => {
          if (dataKey === null || !isOpen) return { recoveryCode: null };
          const renewed = renewRecoveryCode(dataKey);
          shown = {
            code: renewed.recoveryCode,
            keep: async () => {
              // Kept first: if the program stops here, the next start writes it into the file.
              await storeDataKey({ vault, dataKey: renewed.dataKey });
              dataKey = renewed.dataKey;
              await rekey(renewed.dataKey);
            },
          };
          return { recoveryCode: renewed.recoveryCode };
        }),
      "encryption:cancel-renewal": () =>
        serial(async () => {
          if (isOpen) shown = null;
          return true;
        }),
    },
  };
};

export type { ProgramEncryption, ProgramEncryptionOptions };
export { createProgramEncryption, ENCRYPTION_ERRORS };
