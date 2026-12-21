/** A refusal the data process threw, as an answer. */
type ThrownRefusal = {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
  readonly fields: { field: string; message: string }[];
};

/** A data process's refusal as an answer: its code, its sentence and its fields; null for a fault. */
const refusalOf = (error: unknown): ThrownRefusal | null => {
  if (!(error instanceof Error)) return null;
  const { code, fields } = error as Error & {
    code?: unknown;
    fields?: unknown;
  };
  if (typeof code !== "string") return null;
  return {
    ok: false,
    code,
    message: error.message,
    fields: Array.isArray(fields) ? fields : [],
  };
};

export { refusalOf };
