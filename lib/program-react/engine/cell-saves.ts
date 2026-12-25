import type { RecordRow } from "@handijitcom/app-kit/records";
import { createContext } from "react";

/** A record one of whose cells was written, for the lists on the screen that draw it. */
type CellSave = {
  readonly id: string;
  /** The record as it is by then; null once it is deleted or cannot be read. */
  readonly read: () => Promise<RecordRow | null>;
};

type CellSaves = {
  readonly tell: (save: CellSave) => void;
  /** Hears every save until the returned function is called. */
  readonly listen: (hear: (save: CellSave) => void) => () => void;
};

const createCellSaves = (): CellSaves => {
  const heard = new Set<(save: CellSave) => void>();
  return {
    tell: (save) => {
      for (const hear of heard) hear(save);
    },
    listen: (hear) => {
      heard.add(hear);
      return () => {
        heard.delete(hear);
      };
    },
  };
};

/** `EngineProvider`'s: between `useProgramRecordCells` and `useMoreList`. */
const CellSavesContext = createContext<CellSaves>(createCellSaves());

export type { CellSave, CellSaves };
export { CellSavesContext, createCellSaves };
