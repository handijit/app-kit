import { createContext } from "react";

import type { OwnTexts } from "../own-texts";
import type { ENCRYPTION_TEXTS } from "./encryption-texts";

type EncryptionTexts = Required<OwnTexts<typeof ENCRYPTION_TEXTS>>;

/** What an encrypted program's frame tells its screens; null in a program with a plain file. */
type EncryptionInfo = {
  readonly programName: string;
  readonly texts: EncryptionTexts;
  readonly isMemoryLow: boolean;
  /** A damaged file gave way to a backup at this start: who was destroyed since is not known. */
  readonly areDisposalsUnknown: boolean;
};

const EncryptionContext = createContext<EncryptionInfo | null>(null);

export type { EncryptionInfo, EncryptionTexts };
export { EncryptionContext };
