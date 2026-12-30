export type {
  CalendarLayout,
  CalendarRangeView,
  EventPlace,
  RangeDay,
  TimedEvent,
  TimelineRangeView,
} from "./shared/calendar/calendar-range";
export {
  calendarDays,
  eventPlaceKey,
  overlappingEvents,
  overlappingPlaces,
  rangeStart,
  rangeTitle,
  shiftRange,
  SHORT_DAY_NAMES,
} from "./shared/calendar/calendar-range";
export type { DataBus, DataBusOptions } from "./shared/data/data-bus";
export { createDataBus } from "./shared/data/data-bus";
export type { DiagnosticsInput } from "./shared/diagnostics/diagnostics";
export { createDiagnostics, redact } from "./shared/diagnostics/diagnostics";
export {
  failureText,
  messageOf,
  reasonFirst,
} from "./shared/errors/message-of";
export type {
  UserErrorCode,
  UserErrorOptions,
  WithUserErrorsOptions,
} from "./shared/errors/user-error";
export {
  failedResult,
  isUserFacing,
  UserError,
  userMessageOf,
  withUserErrors,
} from "./shared/errors/user-error";
export {
  daysUntil,
  DEFAULT_TIME_ZONE,
  todayIso,
} from "./shared/format/calendar";
export type {
  Format,
  FormatOptions,
  RelativeDayLabels,
  ScaledFormatOptions,
  TimeZoneOptions,
} from "./shared/format/create-format";
export {
  companyVatRate,
  isVatRate,
  VAT_RATE_MAX,
  VAT_RATE_SETTING,
} from "./shared/vat-rate";
export { isDevelopment } from "./shared/platform/is-development";
export { createFormat } from "./shared/format/create-format";
export type { OutputName } from "./shared/format/output-file-name";
export { outputFileName } from "./shared/format/output-file-name";
export type { Discount, DiscountWords } from "./shared/format/discount";
export {
  discountName,
  discountText,
  parseDiscount,
} from "./shared/format/discount";
export type { FieldTexts, FilledFields } from "./shared/format/fill-fields";
export { clearFields, fillFields } from "./shared/format/fill-fields";
export type { Period, PeriodChoice } from "./shared/format/period";
export {
  EVERY_DAY,
  PERIOD_CHOICES,
  periodChoiceOf,
  periodFileDetail,
  periodOf,
  periodText,
} from "./shared/format/period";
export type { Debt, DebtParts } from "./shared/format/debt";
export { debtParts, formatDebt } from "./shared/format/debt";
export {
  formatBytes,
  formatDateTime,
  formatDay,
  formatKurus,
  formatMoney,
  formatPct,
  formatPpm,
  formatPrice,
  formatQuantity,
  formatRate,
  formatRelativeDay,
  formatScaled,
} from "./shared/format/format";
export {
  parseDecimal,
  parseKurus,
  parsePct,
  parsePrice,
  parseQuantity,
  parseRate,
} from "./shared/format/parse-decimal";
export type {
  KeyBinding,
  Shortcut,
  ShortcutConflict,
  ShortcutEvent,
} from "./shared/keymap/keymap";
export {
  findShortcutConflicts,
  formatShortcut,
  matchesShortcut,
  parseShortcut,
  RESERVED_SHORTCUTS,
  shortcutKeys,
} from "./shared/keymap/keymap";
export type { FeatureLabels } from "./shared/labels/feature-labels";
export type { TemplateLabels } from "./shared/labels/template-labels";
export type {
  AppKitLabelOverrides,
  AppKitLabels,
  ReadOnlyLabels,
} from "./shared/labels/labels.constants";
export { DEFAULT_LABELS, mergeLabels } from "./shared/labels/labels.constants";
export type {
  NavCommand,
  NavCommandsOptions,
  NavGroupBase,
  NavItemBase,
} from "./shared/navigation/nav-items";
export {
  currentNavItem,
  navCommands,
  navItemsOf,
  navShortcutOf,
  visibleNavGroups,
  withoutWriteCommands,
} from "./shared/navigation/nav-items";
export type {
  ApplyMoveOptions,
  NavigationMove,
  RouteIdentityOptions,
  RouteLike,
} from "./shared/navigation/navigation-stack";
export {
  applyMove,
  createRouteIdentity,
  sameRoute,
  standsAt,
} from "./shared/navigation/navigation-stack";
export type { WindowPlatform } from "./shared/platform/platform";
export { modifierLabel, platformOf } from "./shared/platform/platform";
export type {
  QuitSequence,
  QuitSequenceOptions,
  QuitWindow,
  UnloadAnswer,
} from "./shared/quit/quit-sequence";
export { createQuitSequence } from "./shared/quit/quit-sequence";
export {
  fitColumns,
  trackMinWidth,
  widenTrack,
} from "./shared/table/fit-columns";
export type { CountedTotal } from "./shared/format/total-text";
export { default as totalText } from "./shared/format/total-text";
export type { TextOverrides } from "./shared/texts/merge-texts";
export { fillText, mergeTexts } from "./shared/texts/merge-texts";
export type { MessageTextDefinition } from "./shared/messages/fill-message";
export {
  COMMON_MESSAGE_MARKS,
  fillMessage,
  messageMoment,
} from "./shared/messages/fill-message";
export type {
  PaymentBalance,
  PaymentLine,
} from "./shared/payments/payment-balance";
export { paymentBalance } from "./shared/payments/payment-balance";
export type { ReadOnlyNotice } from "./types/read-only-notice";
export { PROGRAM_CHANNELS } from "./shared/program-channels";
export {
  WHATSAPP_TEXT_MAX,
  whatsAppLinks,
  whatsAppNumber,
} from "./shared/whatsapp";
export type {
  MainEvaluator,
  TestFault,
  TestUnsavedAnswer,
} from "./shared/program-test-faults";
export {
  answerUnsavedWork,
  programOpenedLinks,
  setProgramTestFault,
  TEST_FAULTS_KEY,
  TEST_OPENED_LINKS_KEY,
  TEST_UNSAVED_KEY,
} from "./shared/program-test-faults";
export type {
  ProgramAnswer,
  ProgramBackupEntry,
  ProgramBackupSettings,
  ProgramBridge,
  ProgramClient,
  ProgramEncryptionAnswer,
  ProgramEncryptionState,
  ProgramEraseAnswer,
  ProgramEraseSummary,
  ProgramDocument,
  ProgramInfo,
  ProgramOutputItem,
  ProgramPrintable,
  ProgramRefusal,
  ProgramSavedFile,
  ProgramRecoveryCode,
  ProgramRestoreAnswer,
  ProgramSheets,
  ProgramTextFile,
  ProgramWhatsAppAnswer,
} from "./shared/program-client";
export { createInFlight, pageRequests } from "./shared/in-flight";
export type { InFlight } from "./shared/in-flight";
export type { TextSize } from "./shared/text-size";
export { TEXT_SIZES } from "./shared/text-size";
export {
  createProgramClient,
  fieldError,
  isProgramRefusal,
  ProgramRefusalError,
} from "./shared/program-client";
