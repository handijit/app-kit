import { readFile, stat } from "node:fs/promises";
import { extname } from "node:path";

const MB = 1024 * 1024;

/** The largest text file a page may ask for, as large as an import's spreadsheet (data). */
const MAX_TEXT_FILE_MB = 50;

const TEXT_FILE_ERRORS = Object.freeze({
  extension: (extensions: readonly string[]): string =>
    `Bu dosya türü burada okunamaz. ${extensions.map((name) => `.${name}`).join(" ya da ")} uzantılı bir dosya seçin.`,
  tooLarge: `Dosya çok büyük. En fazla ${String(MAX_TEXT_FILE_MB)} MB olabilir; daha küçük bir dosya seçin.`,
  encoding:
    "Dosyadaki yazılar okunamadı; dosya bozuk ya da başka bir biçimde olabilir. Dosyayı yeniden indirip deneyin.",
  unreadable:
    "Dosya açılamadı. Yerinde durduğunu ve başka bir programda açık olmadığını kontrol edip yeniden deneyin.",
});

/** A file's text, or the sentence that says why there is none. */
type TextFile =
  | { readonly text: string; readonly error: null }
  | { readonly text: null; readonly error: string };

const unread = (error: string): TextFile => ({ text: null, error });

/**
 * A picked file's text, without its byte order mark. Only an extension that was asked for is read (a
 * system dialog lets any name be typed), and its size is checked before a byte is. Text that is not
 * UTF-8 is refused: read anyway, its Turkish letters would be lost without a word. Never throws.
 */
const readTextFile = async (
  path: string,
  extensions: readonly string[]
): Promise<TextFile> => {
  const extension = extname(path).slice(1).toLowerCase();
  if (!extensions.some((asked) => asked.toLowerCase() === extension))
    return unread(TEXT_FILE_ERRORS.extension(extensions));
  try {
    if ((await stat(path)).size > MAX_TEXT_FILE_MB * MB)
      return unread(TEXT_FILE_ERRORS.tooLarge);
    const bytes = await readFile(path);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return { text, error: null };
    } catch {
      return unread(TEXT_FILE_ERRORS.encoding);
    }
  } catch {
    return unread(TEXT_FILE_ERRORS.unreadable);
  }
};

export { MAX_TEXT_FILE_MB, readTextFile, TEXT_FILE_ERRORS };
