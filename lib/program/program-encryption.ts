import { existsSync, statSync } from "node:fs";
import { totalmem } from "node:os";

import {
  readRecoveryEnvelope,
  renewRecoveryCode,
  resolveDataKey,
  storeDataKey,
  unwrapDataKey,
} from "@handijitcom/data/node";
import type { KeyVault } from "@handijitcom/data/node";
import { isServiceError } from "@handijitcom/data";
import type { DataKey } from "@handijitcom/data";
import type {
  ProgramEncryptionAnswer,
  ProgramEncryptionState,
  ProgramRecoveryCode,
} from "@handijitcom/app-kit";
import type { Handlers } from "@handijitcom/electron/main";

import type { PROGRAM_CONTRACT } from "./program-contract";

/** The channels of an encrypted program's key; a program without one answers them `off`. */
type EncryptionChannel =
  | "encryption:state"
  | "encryption:confirm-code"
  | "encryption:unlock"
  | "encryption:retry"
  | "encryption:renew-code"
  | "encryption:cancel-renewal";

/** What the user reads when the key or the data cannot be opened. */
const ENCRYPTION_ERRORS = Object.freeze({
  keyStore:
    "Bu bilgisayar kayıtlarınızın anahtarını güvenle saklayamıyor, bu yüzden program kayıtları açmadı. Bilgisayar anahtar için izin isterse izin verin, sonra yeniden deneyin. Sürerse bilgisayarı yeniden başlatın.",
  memory:
    "Bilgisayarın belleği kayıtlarınızı açmaya yetmedi. Kayıtlarınız olduğu gibi duruyor. Açık başka programları kapatıp yeniden deneyin; sürerse bilgisayarın belleği artırılmalı.",
  damaged:
    "Kayıtlarınızın dosyası okunamıyor; program onu değiştirmeden durdu. Son yedeği geri yükleyin.",
  unreadable:
    "Kayıtlarınızın dosyası okunamadığı için kod denenemedi. Yeniden deneyin; sürerse Han Dijit'i arayın.",
  other:
    "Kayıtlarınız açılamadı. Yeniden deneyin; sürerse programı kapatıp yeniden açın.",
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
  /** The computer's memory in bytes; `os.totalmem()` by default. */
  readonly memory?: () => number;
};

/** An encrypted program's key from its start to its quit. */
type ProgramEncryption = {
  /** The key once the user is past the first screens; waits until then. */
  readonly key: () => Promise<DataKey>;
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
  memory = totalmem,
}: ProgramEncryptionOptions): ProgramEncryption => {
  let dataKey: DataKey | null = null;
  let isOpen = false;
  const waiting: ((key: DataKey) => void)[] = [];
  /** A code on the screen, and what keeps it once the user has it on paper. */
  let shown: { code: string; keep: () => Promise<void> } | null = null;
  let recover: ((code: string) => Promise<DataKey>) | null = null;

  const isMemoryLow = (): boolean =>
    memory() <
    (sizeOf(dataFile) + sizeOf(`${dataFile}-gunluk`)) * PEAK_FACTOR +
      BESIDE_BYTES;

  const failed = (
    reason: Extract<ProgramEncryptionState, { status: "failed" }>["reason"],
    message: string
  ): ProgramEncryptionState => ({ status: "failed", reason, message });

  const use = async (key: DataKey): Promise<ProgramEncryptionState> => {
    dataKey = key;
    for (const resolve of waiting.splice(0)) resolve(key);
    try {
      await open();
      isOpen = true;
      return { status: "ready", isMemoryLow: isMemoryLow() };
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
      if (
        code === "OUT_OF_MEMORY" ||
        // The system ends a process that asks for more than there is.
        (code === "PROCESS_EXIT" && isMemoryLow())
      )
        return failed("memory", ENCRYPTION_ERRORS.memory);
      if (code === "DATA_CORRUPT")
        return failed("damaged", ENCRYPTION_ERRORS.damaged);
      return failed(
        "other",
        // A failure without a code of its own has a text for developers.
        isServiceError(error) && code !== "DATA_ERROR"
          ? error.message
          : ENCRYPTION_ERRORS.other
      );
    }
  };

  const find = async (): Promise<ProgramEncryptionState> => {
    try {
      const found = await resolveDataKey({ vault, dataFile });
      if (found.status === "needs-code") {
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
      return failed("key-store", ENCRYPTION_ERRORS.keyStore);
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

  return {
    key: () =>
      dataKey === null
        ? new Promise((resolve) => waiting.push(resolve))
        : Promise.resolve(dataKey),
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

/** The key's channels in a program whose data is not encrypted. */
const PLAIN_ENCRYPTION_HANDLERS: ProgramEncryption["handlers"] = {
  "encryption:state": () => ({ status: "off" }),
  "encryption:confirm-code": () => ({ error: null, state: { status: "off" } }),
  "encryption:unlock": () => ({ error: null, state: { status: "off" } }),
  "encryption:retry": () => ({ status: "off" }),
  "encryption:renew-code": () => ({ recoveryCode: null }),
  "encryption:cancel-renewal": () => true,
};

export type { EncryptionChannel, ProgramEncryption, ProgramEncryptionOptions };
export {
  createProgramEncryption,
  ENCRYPTION_ERRORS,
  PLAIN_ENCRYPTION_HANDLERS,
};
