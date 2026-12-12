import { DEFAULT_LABELS } from "../labels/labels.constants";

/** Electron's wrapping of a failed `invoke`: "Error invoking remote method 'x': Error: …". */
const REMOTE_PREFIX =
  /^Error invoking remote method '[^']*': (?:[A-Za-z]*Error: )?/;
/**
 * `@handijitcom/electron`'s IPC error: "[HANDLER_FAILED] documents:get: <detail>". The text is
 * trimmed first, so an empty detail ends at the channel's colon.
 */
const IPC_ERROR = /^\[([A-Z_]+)\] \S+:(?: ([\s\S]*))?$/;
/** The IPC layer's own detail for an error it could not pass on. */
const UNSAFE_DETAIL = "the handler failed";
const TURKISH_LETTERS = /[çğıöşüÇĞİÖŞÜ]/;
/** Words that mark a technical English message (a JavaScript or Node error, a network failure). */
const ENGLISH_WORDS =
  /\b(?:the|is|not|cannot|can't|failed|failure|undefined|null|error|invalid|unexpected|of|to|fetch|network|timeout|denied|properties|function)\b/i;

/**
 * The sentence a failure shows the user, in Turkish with what to do. Main sends its refusals
 * and the data process's problems as Turkish text inside an IPC error (`withUserErrors`); this
 * unwraps it. Anything else — the IPC layer's "handler failed", an input the contract refused,
 * a technical English message, main's own general sentence — becomes `fallback`, never the raw
 * text.
 */
const messageOf = (
  error: unknown,
  fallback: string = DEFAULT_LABELS.errors.unexpected
): string => {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  let text = raw.replace(REMOTE_PREFIX, "").trim();
  const coded = IPC_ERROR.exec(text);
  if (coded !== null) {
    // The code always matches; the detail is absent when it was empty.
    const [, code, detail = ""] = coded as unknown as [string, string, string?];
    // Only main's own wrapper puts the user's text in a HANDLER_FAILED; the other codes (an
    // untrusted sender, an input or answer the schema refused) are bugs, not news.
    if (code !== "HANDLER_FAILED" || detail.trim() === UNSAFE_DETAIL)
      return fallback;
    text = detail.trim();
  }
  // Main's own general sentence: the caller's fallback may say it better for its screen.
  if (text === "" || text === DEFAULT_LABELS.errors.unexpected) return fallback;
  if (!TURKISH_LETTERS.test(text) && ENGLISH_WORDS.test(text)) return fallback;
  return text;
};

/**
 * A summary and its reason: "Yedek alınamadı: Diskte yer kalmadı…". Without a known reason the
 * summary says nothing changed and what to do: "Yedek alınamadı; kayıtlarınız değişmedi…".
 */
const failureText = (
  summary: string,
  error: unknown,
  unchanged: string = DEFAULT_LABELS.errors.unchanged
): string => {
  const reason = messageOf(error, "");
  return reason === "" ? `${summary}; ${unchanged}` : `${summary}: ${reason}`;
};

/**
 * A summary that already says what to do, after the reason when one is known: "Bu dosya bu
 * programın yedeği değil. Yedek geri yüklenemedi; şu anki veriniz değişmedi…".
 */
const reasonFirst = (summary: string, error: unknown): string => {
  const reason = messageOf(error, "");
  if (reason === "") return summary;
  return `${/[.!?]$/.test(reason) ? reason : `${reason}.`} ${summary}`;
};

export { failureText, messageOf, reasonFirst };
