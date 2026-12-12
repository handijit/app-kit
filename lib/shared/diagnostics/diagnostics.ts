/**
 * The diagnostics bundle: what a program sends its support when something goes wrong, with
 * nothing of the customer's in it. Main gathers the facts (its version, the platform, the last
 * log lines, a summary of the settings) and writes the file the user chooses; this builds the
 * text and blacks out what could identify a person or open an account.
 */

/** What a program puts in its bundle. */
type DiagnosticsInput = {
  program: { name: string; version: string };
  /** `process.platform`, `os.release()`, `process.arch`, the Electron and Chromium versions… */
  system: Readonly<Record<string, string>>;
  /** A summary of the settings (never a secret: the bundle blacks out what it recognises, not more). */
  settings?: Readonly<Record<string, unknown>>;
  /** The last lines of the log, oldest first. */
  logs?: readonly string[];
  /** Anything else worth a support person's look (the scheduler's statuses, the data file's size). */
  extra?: Readonly<Record<string, unknown>>;
  /** When it was made (the data contract's instant text). */
  createdAt: string;
};

/** What `redact` blacks out, in this order. */
const PATTERNS: readonly (readonly [RegExp, string])[] = [
  // A key or a token in a URL, a header or a JSON pair: everything after the name (and after
  // an Authorization header's scheme, "Bearer" or "Basic").
  [
    /\b(password|parola|passwd|secret|token|api[_-]?key|authorization|bearer|cookie)(["']?\s*[:=]\s*["']?(?:(?:bearer|basic)\s+)?|\s+)([^\s"',;&]+)/gi,
    "$1$2[gizli]",
  ],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[e-posta]"],
  [/\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, "[iban]"],
  // A long run of letters and digits: a key, a session, a hash.
  [/\b[A-Za-z0-9_-]{32,}\b/g, "[anahtar]"],
  // Phone numbers before the identity numbers: "+90 532 123 45 67", "0532 123 4567".
  [/(?:\+90[\s-]?|\b0)5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g, "[telefon]"],
  [
    /(?:\+90|\b0)\s?\(?[2-4]\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g,
    "[telefon]",
  ],
  // A T.C. identity number (11 digits) or a tax number (10 digits) standing alone.
  [/(?<!\d|\d[.,])\d{10,11}(?!\d|[.,]\d)/g, "[kimlik no]"],
  // A home folder names its user: /Users/ayse/…, C:\Users\ayse\…, /home/ayse/….
  [/(\/Users\/|\/home\/|[A-Z]:\\Users\\)[^/\\\s"']+/gi, "$1~"],
];

/** Blacks out e-mail addresses, phone numbers, IBANs, identity numbers, keys and user folders. */
const redact = (text: string): string =>
  PATTERNS.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    text
  );

/** Redacts every string inside a value. */
const redactValue = (value: unknown): unknown => {
  if (typeof value === "string") return redact(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        /password|parola|secret|token|key|authorization|cookie/i.test(key)
          ? "[gizli]"
          : redactValue(inner),
      ])
    );
  return value;
};

/**
 * The bundle's text: readable JSON, every string blacked out by `redact`, every field whose name
 * says it is a secret replaced whole. Main writes it to the file the user picked.
 */
const createDiagnostics = ({
  program,
  system,
  settings = {},
  logs = [],
  extra = {},
  createdAt,
}: DiagnosticsInput): string =>
  `${JSON.stringify(
    redactValue({
      format: 1,
      createdAt,
      program,
      system,
      settings,
      extra,
      logs,
    }),
    null,
    2
  )}\n`;

export type { DiagnosticsInput };
export { createDiagnostics, redact };
