import { isServiceError } from "@handijitcom/data";
import type { ProgramEncryptionState } from "@handijitcom/app-kit";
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

type Failed = Extract<ProgramEncryptionState, { status: "failed" }>;

/** What the user reads when the data does not open, encrypted or not. */
const OPENING_ERRORS = Object.freeze({
  memory:
    "Bilgisayarın belleği kayıtlarınızı açmaya yetmedi. Kayıtlarınız olduğu gibi duruyor. Açık başka programları kapatıp yeniden deneyin; sürerse bilgisayarın belleği artırılmalı.",
  damaged:
    "Kayıtlarınızın dosyası okunamıyor; program onu değiştirmeden durdu. Son yedeği geri yükleyin.",
  other:
    "Kayıtlarınız açılamadı. Yeniden deneyin; sürerse programı kapatıp yeniden açın.",
});

const codeOf = (error: unknown): unknown =>
  (error as { code?: unknown } | null)?.code;

/** Why the data did not open, as its screen says it. */
const openingFailure = (error: unknown, isMemoryLow = false): Failed => {
  const code = codeOf(error);
  const failed = (reason: Failed["reason"], message: string): Failed => ({
    status: "failed",
    reason,
    message,
  });
  if (
    code === "OUT_OF_MEMORY" ||
    // The system ends a process that asks for more than there is.
    (code === "PROCESS_EXIT" && isMemoryLow)
  )
    return failed("memory", OPENING_ERRORS.memory);
  if (code === "DATA_CORRUPT") return failed("damaged", OPENING_ERRORS.damaged);
  return failed(
    "other",
    // A failure without a code of its own has a text for developers.
    isServiceError(error) && code !== "DATA_ERROR"
      ? error.message
      : OPENING_ERRORS.other
  );
};

/** The key's channels in a program whose data is not encrypted and open. */
const PLAIN_ENCRYPTION_HANDLERS: Pick<
  Handlers<typeof PROGRAM_CONTRACT>,
  EncryptionChannel
> = {
  "encryption:state": () => ({ status: "off" }),
  "encryption:confirm-code": () => ({ error: null, state: { status: "off" } }),
  "encryption:unlock": () => ({ error: null, state: { status: "off" } }),
  "encryption:retry": () => ({ status: "off" }),
  "encryption:renew-code": () => ({ recoveryCode: null }),
  "encryption:cancel-renewal": () => true,
};

/** A plain program's data from its start to its quit. */
type ProgramOpening = {
  /** Opens the data; a failure is the state the page shows, not an error. */
  readonly start: () => Promise<void>;
  readonly isOpen: () => boolean;
  readonly handlers: typeof PLAIN_ENCRYPTION_HANDLERS;
};

/**
 * The opening of data that is not encrypted (7.6): the page asks where it stands on the encrypted
 * program's channels, `off` once it is open and `failed` with the reason until then, so a damaged
 * file has one screen in every program.
 */
const createProgramOpening = ({
  open,
  onError,
}: {
  readonly open: () => Promise<void>;
  readonly onError: (cause: unknown) => void;
}): ProgramOpening => {
  let isOpen = false;
  const attempt = async (): Promise<ProgramEncryptionState> => {
    try {
      await open();
      isOpen = true;
      return { status: "off" };
    } catch (error) {
      onError(error);
      return openingFailure(error);
    }
  };
  let state: Promise<ProgramEncryptionState> = Promise.resolve({
    status: "off",
  });
  return {
    start: async () => {
      state = attempt();
      await state;
    },
    isOpen: () => isOpen,
    handlers: {
      ...PLAIN_ENCRYPTION_HANDLERS,
      "encryption:state": () => state,
      // One attempt at a time: a second click waits for the first one's outcome.
      "encryption:retry": () =>
        (state = state.then((current) => (isOpen ? current : attempt()))),
    },
  };
};

export type { EncryptionChannel, ProgramOpening };
export {
  createProgramOpening,
  OPENING_ERRORS,
  openingFailure,
  PLAIN_ENCRYPTION_HANDLERS,
};
