import { basename } from "node:path";

/** Characters no file name on Windows or macOS may hold. */
const FORBIDDEN = '<>:"/\\|?*';

/** A file name the user may keep: no folder, no forbidden character, the extension at its end. */
const safeFileName = (name: string, extension: string): string => {
  const base =
    [...basename(name)]
      .filter((char) => char.charCodeAt(0) >= 32 && !FORBIDDEN.includes(char))
      .join("")
      .trim() || "belge";
  return base.toLowerCase().endsWith(`.${extension}`)
    ? base
    : `${base}.${extension}`;
};

export { safeFileName };
