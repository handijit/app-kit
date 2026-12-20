import { isMobilePhone, normalizePhone } from "@handijitcom/tr";

/**
 * The longest text a program hands to WhatsApp: a ready message (an appointment, a job that is
 * ready, the lines awaiting approval), never a document.
 */
const WHATSAPP_TEXT_MAX = 4000;

/**
 * The number WhatsApp's links take for a Turkish mobile phone, in any form `@handijitcom/tr` reads
 * ("0532 123 45 67", "+90 532 123 45 67"): the country code and the number, digits only
 * ("905321234567"). A landline, a foreign or an unreadable number gives null: WhatsApp is a
 * mobile's.
 */
const whatsAppNumber = (phone: unknown): string | null =>
  isMobilePhone(phone) ? (normalizePhone(phone) as string).slice(1) : null;

/**
 * The two ways to open a chat with `text` written in it (the user sends it): the WhatsApp
 * application's own link (`whatsapp://send`) and the web link (`https://wa.me/`), which the
 * browser opens in WhatsApp Web or hands to the application.
 */
const whatsAppLinks = (
  number: string,
  text: string
): { readonly app: string; readonly web: string } => {
  const message = encodeURIComponent(text);
  return {
    app: `whatsapp://send?phone=${number}&text=${message}`,
    web: `https://wa.me/${number}?text=${message}`,
  };
};

export { WHATSAPP_TEXT_MAX, whatsAppLinks, whatsAppNumber };
