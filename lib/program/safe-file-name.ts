import { basename } from "node:path";

import { outputFileName } from "@handijitcom/app-kit";
import type { OutputName } from "@handijitcom/app-kit";

/** Characters no file name on Windows or macOS may hold. */
const FORBIDDEN = '<>:"/\\|?*';

/** The names Windows keeps for its devices, whatever their extension is. */
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

/** A file name the user may keep: no folder, no forbidden character, the extension at its end. */
const safeFileName = (name: string, extension: string): string => {
  const base =
    [...basename(name)]
      .filter((char) => char.charCodeAt(0) >= 32 && !FORBIDDEN.includes(char))
      .join("")
      .trim() || "belge";
  const ending = `.${extension}`;
  const stem = base.toLowerCase().endsWith(ending)
    ? base.slice(0, -ending.length)
    : base;
  return `${DEVICE.test(stem) ? `${stem}-belge` : stem}${stem === base ? ending : base.slice(-ending.length)}`;
};

/** The name an output's file is offered with: an engine's own text, or the parts it gives. */
const offeredFileName = (
  name: string | OutputName,
  extension: string
): string =>
  typeof name === "string"
    ? safeFileName(name, extension)
    : outputFileName(name, extension);

export { offeredFileName, safeFileName };
