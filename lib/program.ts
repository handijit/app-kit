// The program entry (Electron's main process): a Han Dijit desktop program's whole start in one
// function, so neither a program nor an engine copies it.
export type {
  ProgramBackup,
  ProgramBackupOptions,
} from "./program/program-backup";
export { BACKUP_JOB_ID, createProgramBackup } from "./program/program-backup";
export {
  backupSettingsSchema,
  documentPdfSchema,
  documentPrintSchema,
  PROGRAM_CONTRACT,
} from "./program/program-contract";
export type {
  DocumentHandlersOptions,
  DocumentWindow,
} from "./program/program-documents";
export {
  createDocumentHandlers,
  DOCUMENT_CSP,
  DOCUMENT_WINDOW_OPTIONS,
} from "./program/program-documents";
export type {
  GuardLicense,
  ProgramGuard,
  ProgramGuardOptions,
  TrialUsageLine,
} from "./program/program-guard";
export { createProgramGuard } from "./program/program-guard";
export type {
  DialogLike,
  ProgramHandlersOptions,
} from "./program/program-handlers";
export { createProgramHandlers } from "./program/program-handlers";
export type { TestFaults } from "./program/program-test-faults";
export {
  createTestFaults,
  installTestFaults,
} from "./program/program-test-faults";
export type {
  Program,
  ProgramContext,
  ProgramExtension,
  ProgramExtensionContext,
  ProgramOptions,
} from "./program/start-program";
export {
  PROGRAM_IPC_CONTRACT,
  PROGRAM_LINK_EVENTS,
  programSchemeOf,
  startProgram,
} from "./program/start-program";
