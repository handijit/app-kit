import { createContext } from "react";

/**
 * Grows when the records on screen may have changed under it (8.14): a restore, or a write of the
 * program's other window. A list reads again; `ProgramFrame` provides it.
 */
const DataRoundContext = createContext(0);

export { DataRoundContext };
