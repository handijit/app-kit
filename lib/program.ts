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
  whatsAppSchema,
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
  ProgramEncryption,
  ProgramEncryptionOptions,
} from "./program/program-encryption";
export {
  createProgramEncryption,
  ENCRYPTION_ERRORS,
} from "./program/program-encryption";
export type { EncryptionChannel } from "./program/program-opening";
export { PLAIN_ENCRYPTION_HANDLERS } from "./program/program-opening";
export type {
  GuardLicense,
  ProgramGuard,
  ProgramGuardOptions,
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
  recordOpenedLink,
} from "./program/program-test-faults";
export type { EngineStartOptions } from "./program/engine-program-options";
export { engineProgramOptions } from "./program/engine-program-options";
export type { OperationCall, OperationData } from "./program/operation-call";
export { createOperationCall } from "./program/operation-call";
export type { OperationJob } from "./program/operation-jobs";
export { createOperationJobs } from "./program/operation-jobs";
export type {
  LicenseTarget,
  LocalLicenseState,
} from "./program/program-license";
export {
  LOCAL_LICENSE_STATES,
  programLicense,
} from "./program/program-license";
export type {
  OutputDialog,
  OutputHandlersOptions,
  OutputItem,
  ProgramOutputs,
} from "./program/program-outputs";
export {
  createOutputHandlers,
  MAX_IMPORT_ROWS,
  OUTPUT_ERRORS,
} from "./program/program-outputs";
export type { WhatsAppHandlersOptions } from "./program/program-whatsapp";
export {
  createWhatsAppHandlers,
  WHATSAPP_ERRORS,
} from "./program/program-whatsapp";
export type {
  Program,
  ProgramContext,
  ProgramExtension,
  ProgramExtensionContext,
  ProgramOptions,
} from "./program/start-program";
export type { ProgramWindowOptions } from "./program/program-windows";
export { PROGRAM_IPC_CONTRACT, startProgram } from "./program/start-program";
