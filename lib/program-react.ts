// A Han Dijit desktop program's React (3.0): its frame, its backup settings and the hooks every
// program screen uses under the frame. Apart from /react, so a package that draws with app-kit
// (a domain's screens, a web panel) never needs Electron, the subscription or the program logo.
export type { ProgramFrameProps } from "./program-react/program-frame";
export {
  ADDONS_VIEW,
  FIRST_RUN_SEEN,
  ProgramFrame,
  TOUR_OFFER_SEEN,
} from "./program-react/program-frame";
export { CompanyLogoSettings } from "./program-react/company-logo-settings";
export { BackupSettings } from "./program-react/backup-settings";
export {
  SUBSCRIPTION_SECTION,
  SubscriptionSettings,
} from "./program-react/subscription-settings";
export type { DocumentActions } from "./program-react/use-document-actions";
export { useDocumentActions } from "./program-react/use-document-actions";
export type { ProgramState } from "./program-react/program-context";
export { useProgramClient, useSeen } from "./program-react/program-context";
export type { Load } from "./program-react/use-load";
export { LOAD_FAILED, useLoad } from "./program-react/use-load";
