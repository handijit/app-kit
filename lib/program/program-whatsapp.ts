import { whatsAppLinks, whatsAppNumber } from "@handijitcom/app-kit";
import type { Handlers } from "@handijitcom/electron/main";

import type { PROGRAM_CONTRACT } from "./program-contract";

/** What the handler reaches: whether WhatsApp's application is installed, and the opener. */
type WhatsAppHandlersOptions = {
  /** Whether an application takes `whatsapp://` links (Electron's `getApplicationNameForProtocol`). */
  readonly hasApp: () => boolean;
  /** Hands a link to the operating system (`shell.openExternal`); a test build records it. */
  readonly open: (url: string) => Promise<void>;
};

/** The sentences a page shows when WhatsApp did not open. */
const WHATSAPP_ERRORS = Object.freeze({
  notMobile:
    "Bu numara bir cep telefonu değil; WhatsApp yalnız cep telefonuyla açılır.",
  failed:
    "WhatsApp açılamadı. WhatsApp'ın ya da tarayıcının açılabildiğini denetleyip yeniden deneyin.",
});

/**
 * Main's handler of `external:whatsapp` (ORTAK section 13: the program sends nothing): the chat
 * of a Turkish mobile phone opened with the ready text, in WhatsApp's application when one is
 * installed, otherwise at wa.me in the browser (WhatsApp Web, or the application it offers). The
 * user reads the text and presses Send in WhatsApp. The links are built here from the checked
 * number and the encoded text, never taken from the page.
 */
const createWhatsAppHandlers = ({
  hasApp,
  open,
}: WhatsAppHandlersOptions): Pick<
  Handlers<typeof PROGRAM_CONTRACT>,
  "external:whatsapp"
> => ({
  "external:whatsapp": async ({ phone, text }) => {
    const number = whatsAppNumber(phone);
    if (number === null)
      return { opened: null, error: WHATSAPP_ERRORS.notMobile };
    const links = whatsAppLinks(number, text);
    const isApp = hasApp();
    try {
      await open(isApp ? links.app : links.web);
      return { opened: isApp ? "app" : "web", error: null };
    } catch {
      return { opened: null, error: WHATSAPP_ERRORS.failed };
    }
  },
});

export type { WhatsAppHandlersOptions };
export { createWhatsAppHandlers, WHATSAPP_ERRORS };
