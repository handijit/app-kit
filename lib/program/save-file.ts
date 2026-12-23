import {
  access,
  chmod,
  constants,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";

/** A virus scanner holds a file that was just written for a moment (Windows). */
const RENAME_TRIES = 4;
const RENAME_WAIT_MS = 100;
const HELD = ["EACCES", "EBUSY", "EPERM"];

const codeOf = (error: unknown): string | undefined =>
  (error as NodeJS.ErrnoException).code;

/** The file the path leads to, through its links, with its permissions; null when there is none. */
const existing = async (
  path: string
): Promise<{ readonly path: string; readonly mode: number } | null> => {
  try {
    const target = await realpath(path);
    return { path: target, mode: (await stat(target)).mode & 0o777 };
  } catch (error) {
    if (codeOf(error) === "ENOENT") return null;
    throw error;
  }
};

const replace = async (from: string, to: string): Promise<void> => {
  for (let turn = 1; ; turn += 1)
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (turn === RENAME_TRIES || !HELD.includes(codeOf(error) ?? ""))
        throw error;
      await new Promise((resolve) => setTimeout(resolve, RENAME_WAIT_MS));
    }
};

/**
 * Writes a file the user picked, whole or not at all: the bytes are flushed to a hidden file beside
 * it, which then takes its name. When anything fails, or the program stops halfway, the file that
 * was there stays as it was. It keeps its permissions, a link keeps leading to it, one that is
 * read-only is refused, and a folder that is not there is an error.
 */
const saveFile = async (path: string, bytes: Uint8Array): Promise<void> => {
  const old = await existing(path);
  const target = old?.path ?? path;
  // A rename asks nothing of the file it replaces.
  if (old !== null) await access(target, constants.W_OK);
  const temporary = join(dirname(target), `.${crypto.randomUUID()}.tmp`);
  try {
    await writeFile(temporary, bytes, { flag: "wx", flush: true });
    if (old !== null) await chmod(temporary, old.mode);
    await replace(temporary, target);
  } catch (error) {
    // A cleanup that fails must not hide why the write failed.
    await rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
};

export { RENAME_TRIES, saveFile };
