import type { EngineError } from "@handijitcom/engine-kit";

/** The details an engine's error carries. */
type RefusalDetails = ConstructorParameters<typeof EngineError>[2] extends
  { details?: infer D } | undefined
  ? D
  : never;

/** A refusal the data process threw, as an answer. */
type ThrownRefusal = {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
  readonly fields: { field: string; message: string }[];
  /** What the page does with it: `accept` makes it a question ("Evet, yine de"), `field` names its box. */
  readonly details?: RefusalDetails;
};

/** The file system's codes a program meets when a file or folder is not as expected. */
const SYSTEM_CODES: ReadonlySet<string> = new Set([
  "EBUSY",
  "EEXIST",
  "EIO",
  "EISDIR",
  "EMFILE",
  "ENOENT",
  "ENOTDIR",
  "ENOTEMPTY",
]);

/**
 * Whether a code marks a fault, whose text is for developers: `DATA_ERROR` (the data process gave no
 * code), Node's and SQLite's own (`ERR_SQLITE_ERROR`) and the file system's. The user reads the
 * program's general sentence instead.
 */
const isFaultCode = (code: string): boolean =>
  code === "DATA_ERROR" || code.startsWith("ERR_") || SYSTEM_CODES.has(code);

/** A data process's refusal as an answer: its code, its sentence, its fields and its details; null for a fault. */
const refusalOf = (error: unknown): ThrownRefusal | null => {
  if (!(error instanceof Error)) return null;
  const { code, fields, details } = error as Error & {
    code?: unknown;
    fields?: unknown;
    details?: RefusalDetails;
  };
  if (typeof code !== "string" || isFaultCode(code)) return null;
  return {
    ok: false,
    code,
    message: error.message,
    fields: Array.isArray(fields) ? fields : [],
    ...(details === undefined ? {} : { details }),
  };
};

export type { RefusalDetails };
export { isFaultCode, refusalOf };
