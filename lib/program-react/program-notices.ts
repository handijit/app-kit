import { createContext } from "react";

import { ENCRYPTION_TEXTS } from "./encryption/encryption-texts";
import type { EncryptionTexts } from "./encryption/encryption-context";

/** What the frame says to every screen: the words of its backups, the strips over the program. */
type ProgramNotices = {
  readonly texts: EncryptionTexts;
  /** Warnings of this start: a file too large for the memory, what a restore could not bring. */
  readonly warnings: readonly string[];
};

const ProgramNoticesContext = createContext<ProgramNotices>({
  texts: ENCRYPTION_TEXTS,
  warnings: [],
});

export type { ProgramNotices };
export { ProgramNoticesContext };
