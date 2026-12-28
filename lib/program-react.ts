// A Han Dijit desktop program's React (3.0): its frame, its backup settings and the hooks every
// program screen uses under the frame. Apart from /react, so a package that draws with app-kit
// (a domain's screens, a web panel) never needs Electron, the license or the program logo.
export type { ProgramFrameProps } from "./program-react/program-frame";
export {
  FIRST_RUN_SEEN,
  ProgramFrame,
  TOUR_OFFER_SEEN,
} from "./program-react/program-frame";
export type { BarItem, ProgramBar } from "./program-react/status-bar";
export { CompanyLogoSettings } from "./program-react/company-logo-settings";
export {
  DOCUMENT_CHOICE_CHANNELS,
  DOCUMENT_CHOICE_TEXTS,
  useDocumentChoiceSettings,
} from "./program-react/settings/document-choice-settings";
export { BackupSettings } from "./program-react/backup/backup-settings";
export { ERASE_TEXTS } from "./program-react/backup/erase-all";
export {
  TEXT_SIZE_TEXTS,
  TextSizeSettings,
} from "./program-react/settings/text-size-settings";
export {
  THEME_TEXTS,
  ThemeSettings,
} from "./program-react/settings/theme-settings";
export { BACKUP_TEXTS } from "./program-react/backup/backup-texts";
export { ENCRYPTION_TEXTS } from "./program-react/encryption/encryption-texts";
export {
  LICENSE_SECTION,
  LicenseSettingsSection,
} from "./program-react/license-settings";
export type { DocumentActions } from "./program-react/use-document-actions";
export { useDocumentActions } from "./program-react/use-document-actions";
export type {
  Engine,
  EngineSource,
} from "./program-react/engine/engine-provider";
export {
  EngineProvider,
  useEngine,
} from "./program-react/engine/engine-provider";
export type { DayStartProps } from "./program-react/engine/day-start";
export { DayStart } from "./program-react/engine/day-start";
export type { HelpMenuItem } from "./program-react/engine/help-screen-of";
export { createHelpScreenOf } from "./program-react/engine/help-screen-of";
export type { TileData, TileSources } from "./program-react/engine/load-tiles";
export { loadTiles } from "./program-react/engine/load-tiles";
export type { Printouts } from "./program-react/engine/printouts";
export {
  PRINTOUT_TEXTS,
  PrintoutProvider,
  useKeptPrintouts,
  usePrintouts,
} from "./program-react/engine/printouts";
export type { ProgramRecordDialogProps } from "./program-react/engine/program-record-dialog";
export { useProgramRecordCells } from "./program-react/engine/program-record-cells";
export { ProgramRecordDialog } from "./program-react/engine/program-record-dialog";
export type { ProgramSearchProps } from "./program-react/engine/program-search";
export { ProgramSearch } from "./program-react/engine/program-search";
export type {
  FirstStartProps,
  FirstStartSetup,
} from "./program-react/first-start/first-start";
export {
  FIRST_START_TEXTS,
  FirstStart,
} from "./program-react/first-start/first-start";
export type {
  CommonMarks,
  MessageAsk,
  MessageDialogProps,
} from "./program-react/messages/messages";
export {
  MessageButton,
  MessageDialog,
  PhoneWithMessage,
} from "./program-react/messages/messages";
export type { ReasonDialogProps } from "./program-react/forms/reason-dialog";
export {
  REASON_DIALOG_TEXTS,
  ReasonDialog,
} from "./program-react/forms/reason-dialog";
export type {
  FieldProblem,
  FormSave,
} from "./program-react/forms/use-form-save";
export { useFormSave } from "./program-react/forms/use-form-save";
export { sayError } from "./program-react/say-error";
export type { TakenVatRate } from "./program-react/settings/vat-rate";
export {
  useCompanyVatRate,
  useVatRateHint,
} from "./program-react/settings/vat-rate";
export type { NumberSetting } from "./program-react/settings/number-settings";
export { useNumberSettings } from "./program-react/settings/number-settings";
export type {
  ClosedDay,
  DayHours,
  OpeningHours,
  OpeningHoursOptions,
} from "./program-react/settings/opening-hours";
export {
  OPENING_HOURS_CHANNELS,
  OPENING_HOURS_TEXTS,
  useOpeningHours,
} from "./program-react/settings/opening-hours";
export {
  COMPANY_SETTINGS_TEXTS,
  useCompanySettings,
} from "./program-react/settings/company-settings";
export {
  EXPORT_TEXTS,
  ExportSettings,
} from "./program-react/settings/export-settings";
export type { ImportOutcome } from "./program-react/settings/import-settings";
export {
  IMPORT_TEXTS,
  ImportPage,
  ImportSettings,
} from "./program-react/settings/import-settings";
export {
  MESSAGE_TEXT_SETTINGS_TEXTS,
  useMessageTextSettings,
} from "./program-react/settings/message-text-settings";
export type { RecordListSettingsProps } from "./program-react/settings/record-list-settings";
export { RecordListSettings } from "./program-react/settings/record-list-settings";
export {
  SAMPLE_TEXTS,
  SampleSettings,
} from "./program-react/settings/sample-settings";
export type {
  SettingsForm,
  SettingsFormOptions,
  SettingsSectionState,
} from "./program-react/settings/use-settings-form";
export { useSettingsForm } from "./program-react/settings/use-settings-form";
export type { ProgramState } from "./program-react/program-context";
export {
  useProgramClient,
  useSeen,
  useTakenBack,
} from "./program-react/program-context";
export type { Load } from "./program-react/use-load";
export { LOAD_FAILED, useLoad } from "./program-react/use-load";
export type { ListedRows, MoreList } from "./program-react/more-list";
export {
  LIST_ROWS,
  ListCount,
  readAll,
  useMoreList,
} from "./program-react/more-list";
export type {
  WhatsAppDialogProps,
  WhatsAppSent,
  WhatsAppText,
} from "./program-react/whatsapp-dialog";
export {
  WHATSAPP_DIALOG_TEXTS,
  WhatsAppDialog,
} from "./program-react/whatsapp-dialog";
