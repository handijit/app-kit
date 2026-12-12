import { DATA_TEXTS, DataError, isServiceError } from "@handijitcom/data";

import { DEFAULT_LABELS } from "../labels/labels.constants";

/** Why main refused on purpose. */
type UserErrorCode = "FORBIDDEN" | "NOT_ENTITLED" | "LIMIT_REACHED" | "FAILED";

/**
 * A refusal main raises on purpose, whose message is already written for the user (a
 * permission the role lacks, a lapsed trial, a full trial limit). It crosses to the window as
 * it is.
 */
class UserError extends Error {
  readonly code: UserErrorCode;

  constructor(message: string, code: UserErrorCode = "FAILED") {
    super(message);
    this.name = "UserError";
    this.code = code;
  }
}

/** How a program reads its failures. */
type UserErrorOptions = {
  /**
   * The codes of the program's own engine whose messages are written for the user (a
   * `DataError` the data process sent without a package's name: `INVALID`, `CONFLICT` …).
   * A package's refusal (a `ServiceError` with its own name) always is.
   */
  refusalCodes?: Iterable<string>;
  /** Whether a failure is the disk being full: `isDiskFull` of `@handijitcom/data/node`. Default `ENOSPC`. */
  isDiskFull?: (cause: unknown) => boolean;
  /** The general sentence for anything else (default `DEFAULT_LABELS.errors.unexpected`). */
  unexpected?: string;
};

/**
 * The data process's codes (the host's and the client's own failures):
 * each comes with its sentence already written (`DATA_TEXTS`, or the program's own texts), so
 * its message is shown; the sentence here is for a failure that arrives without one.
 */
const DATA_CODE_TEXTS: Readonly<Record<string, string>> = {
  DISK_FULL: DATA_TEXTS.host.diskFull,
  DATA_CORRUPT: DATA_TEXTS.host.corrupt,
  DAMAGED_BACKUP: DATA_TEXTS.host.damagedBackup,
  READ_ONLY: DATA_TEXTS.host.readOnly,
  SCHEMA_TOO_NEW: DATA_TEXTS.host.schemaTooNew,
  NOT_INITIALISED: DATA_TEXTS.host.notInitialised,
  TIMEOUT: DATA_TEXTS.client.timeout,
  PROCESS_EXIT: DATA_TEXTS.client.processExit,
  PROCESS_START: DATA_TEXTS.client.processStart,
};

const isNoSpace = (cause: unknown): boolean =>
  cause instanceof Error &&
  (cause as Error & { code?: unknown }).code === "ENOSPC";

/**
 * Whether a failure's own message is written for the user: main's `UserError`, a package's
 * refusal (a `ServiceError` under its own name, sent whole across the data
 * process's port), a data process failure with one of its codes, or one of the program's own
 * refusal codes. Anything else (a JavaScript error, an English message, a schema version's
 * developer message) belongs in the log.
 */
const isUserFacing = (
  cause: unknown,
  { refusalCodes = [] }: UserErrorOptions = {}
): boolean => {
  if (cause instanceof UserError) return true;
  if (!isServiceError(cause) || cause.name === "SchemaTooNewError")
    return false;
  if (cause.name !== "DataError") return true;
  const { code } = cause as DataError;
  return (
    Object.hasOwn(DATA_CODE_TEXTS, code) || new Set(refusalCodes).has(code)
  );
};

/**
 * The Turkish sentence the user reads for a failure: an expected refusal's own message (the
 * data process's sentence for its code when it came without one), a full disk, or the general
 * "not completed, nothing changed".
 */
const userMessageOf = (
  cause: unknown,
  options: UserErrorOptions = {}
): string => {
  const unexpected = options.unexpected ?? DEFAULT_LABELS.errors.unexpected;
  // A file a newer build wrote: the error's own message names versions, for developers.
  if (cause instanceof DataError && cause.code === "SCHEMA_TOO_NEW")
    return DATA_TEXTS.host.schemaTooNew;
  if (isUserFacing(cause, options)) {
    const { message, code } = cause as Error & { code: string };
    return (
      message ||
      (Object.hasOwn(DATA_CODE_TEXTS, code)
        ? (DATA_CODE_TEXTS[code] as string)
        : unexpected)
    );
  }
  if ((options.isDiskFull ?? isNoSpace)(cause)) return DATA_TEXTS.host.diskFull;
  return unexpected;
};

/** The `{ ok: false }` answer of a channel whose result has a failure branch. */
const failedResult = (
  cause: unknown,
  options?: UserErrorOptions
): { ok: false; code: "FAILED"; message: string } => ({
  ok: false,
  code: "FAILED",
  message: userMessageOf(cause, options),
});

type AnyHandler = (...args: never[]) => unknown;

/** How `withUserErrors` hands a failure to `@handijitcom/electron`. */
type WithUserErrorsOptions = UserErrorOptions & {
  /** The error type the IPC layer passes through as it is (`IpcError` of `@handijitcom/electron/main`). */
  isIpcError: (cause: unknown) => boolean;
  /** Makes that error for a channel, with the user's sentence as its detail. */
  toIpcError: (channel: string, message: string) => Error;
  /** Receives an unexpected failure, for the log; expected refusals are not logged. */
  onUnexpected: (channel: string, cause: unknown) => void;
};

/**
 * Wraps every IPC handler so that a failure reaches the window in Turkish. `@handijitcom/electron`
 * turns an error that is not its `IpcError` into "[HANDLER_FAILED] <channel>: the handler
 * failed" (it cannot know which messages are safe); this layer hands it an `IpcError` whose
 * detail is the user's sentence, and the page reads it back with `messageOf`. The IPC layer's
 * types are passed in, so this loads without Electron.
 */
const withUserErrors = <H extends Record<string, AnyHandler>>(
  handlers: H,
  { isIpcError, toIpcError, onUnexpected, ...options }: WithUserErrorsOptions
): H =>
  Object.fromEntries(
    Object.entries(handlers).map(([channel, handler]) => [
      channel,
      async (...args: never[]) => {
        try {
          return await handler(...args);
        } catch (cause) {
          if (isIpcError(cause)) throw cause;
          if (!isUserFacing(cause, options)) onUnexpected(channel, cause);
          throw toIpcError(channel, userMessageOf(cause, options));
        }
      },
    ])
  ) as H;

export type { UserErrorCode, UserErrorOptions, WithUserErrorsOptions };
export { failedResult, isUserFacing, UserError, userMessageOf, withUserErrors };
