import { describe, expect, test, vi } from "vitest";

import {
  createWhatsAppHandlers,
  WHATSAPP_ERRORS,
} from "../../lib/program/program-whatsapp";

const handler =
  (options: { hasApp: () => boolean; open: (url: string) => Promise<void> }) =>
  (input: { phone: string; text: string }) =>
    createWhatsAppHandlers(options)["external:whatsapp"](input, {} as never);

describe("createWhatsAppHandlers", () => {
  test("should open the application's chat when WhatsApp is installed", async () => {
    const open = vi.fn<(url: string) => Promise<void>>(async () => undefined);
    const answer = await handler({ hasApp: () => true, open })({
      phone: "0532 123 45 67",
      text: "Randevunuz 21.12.2026 10:00.",
    });
    expect(answer).toEqual({ opened: "app", error: null });
    expect(open).toHaveBeenCalledWith(
      `whatsapp://send?phone=905321234567&text=${encodeURIComponent("Randevunuz 21.12.2026 10:00.")}`
    );
  });

  test("should open wa.me in the browser without the application", async () => {
    const open = vi.fn<(url: string) => Promise<void>>(async () => undefined);
    const answer = await handler({ hasApp: () => false, open })({
      phone: "+905321234567",
      text: "Hazır.",
    });
    expect(answer).toEqual({ opened: "web", error: null });
    expect(open).toHaveBeenCalledWith(
      "https://wa.me/905321234567?text=Haz%C4%B1r."
    );
  });

  test("should refuse a number that is not a Turkish mobile phone, opening nothing", async () => {
    const open = vi.fn<(url: string) => Promise<void>>(async () => undefined);
    const answer = await handler({ hasApp: () => true, open })({
      phone: "0212 123 45 67",
      text: "Hazır.",
    });
    expect(answer).toEqual({ opened: null, error: WHATSAPP_ERRORS.notMobile });
    expect(open).not.toHaveBeenCalled();
  });

  test("should answer the failure in words when the system cannot open the link", async () => {
    const answer = await handler({
      hasApp: () => false,
      open: async () => {
        throw new Error("no handler");
      },
    })({ phone: "05321234567", text: "Hazır." });
    expect(answer).toEqual({ opened: null, error: WHATSAPP_ERRORS.failed });
  });
});
