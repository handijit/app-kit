import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "@handijitcom/ui";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { createProgramClient, WHATSAPP_TEXT_MAX } from "../../lib/index";
import { WHATSAPP_DIALOG_TEXTS, WhatsAppDialog } from "../../lib/program-react";
import type { WhatsAppDialogProps } from "../../lib/program-react";
import { ProgramStateProvider } from "../../lib/program-react/program-context";
import { Ui } from "../records/support/ui";

const TEXTS = [
  {
    id: "ready",
    label: "Aracınız hazır",
    text: "Sayın Ayşe Yılmaz, aracınız hazır.",
  },
  {
    id: "approval",
    label: "Onay listesi",
    text: "Sayın Ayşe Yılmaz, onayınızı bekleyenler:\n• Balata 1.250,00 TL",
  },
] as const;

const setup = (
  props: Partial<WhatsAppDialogProps> = {},
  open: (input: unknown) => Promise<unknown> = async () => ({
    opened: "app",
    error: null,
  })
) => {
  const invoke = vi.fn(async (channel: string, input?: unknown) =>
    channel === "external:whatsapp" ? open(input) : null
  );
  const client = createProgramClient({ invoke });
  const onClose = vi.fn();
  const wrap = ({ children }: { children: ReactNode }) => (
    <Ui>
      <ProgramStateProvider client={client}>{children}</ProgramStateProvider>
    </Ui>
  );
  render(
    <WhatsAppDialog
      isOpen
      onClose={onClose}
      recipient={{ name: "Ayşe Yılmaz", phone: "+905321234567" }}
      texts={TEXTS}
      {...props}
    />,
    { wrapper: wrap }
  );
  return { invoke, onClose };
};

const message = (): HTMLTextAreaElement =>
  screen.getByRole("textbox", { name: /Mesaj/u });
const openButton = (): HTMLElement =>
  screen.getByRole("button", { name: WHATSAPP_DIALOG_TEXTS.open });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("WhatsAppDialog", () => {
  test("should open WhatsApp with the chosen text as the user left it, then close", async () => {
    const success = vi.spyOn(toast, "success");
    const onOpened = vi.fn();
    const { invoke, onClose } = setup({ onOpened });
    expect(screen.getByText("WhatsApp mesajı · Ayşe Yılmaz")).toBeTruthy();
    expect(screen.getByText("0532 123 45 67")).toBeTruthy();
    expect(message().value).toBe(TEXTS[0].text);
    fireEvent.click(screen.getByRole("radio", { name: "Onay listesi" }));
    expect(message().value).toBe(TEXTS[1].text);
    fireEvent.change(message(), {
      target: { value: `  ${TEXTS[1].text}\nTeşekkürler.  ` },
    });
    fireEvent.click(openButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const sent = `${TEXTS[1].text}\nTeşekkürler.`;
    expect(invoke).toHaveBeenCalledWith("external:whatsapp", {
      phone: "+905321234567",
      text: sent,
    });
    expect(onOpened).toHaveBeenCalledWith({ id: "approval", text: sent });
    expect(success).toHaveBeenCalledWith(WHATSAPP_DIALOG_TEXTS.opened);
  });

  test("should say so when WhatsApp opened in the browser", async () => {
    const success = vi.spyOn(toast, "success");
    const { onClose } = setup({ initialTextId: "approval" }, async () => ({
      opened: "web",
      error: null,
    }));
    expect(message().value).toBe(TEXTS[1].text);
    fireEvent.click(openButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(success).toHaveBeenCalledWith(WHATSAPP_DIALOG_TEXTS.openedWeb);
  });

  test("should show main's sentence when WhatsApp did not open, and stay open", async () => {
    const { onClose } = setup({}, async () => ({
      opened: null,
      error: "WhatsApp açılamadı.",
    }));
    fireEvent.click(openButton());
    expect(await screen.findByText("WhatsApp açılamadı.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    // A change of the text clears it.
    fireEvent.change(message(), { target: { value: "Yeni metin" } });
    expect(screen.queryByText("WhatsApp açılamadı.")).toBeNull();
  });

  test("should say it could not open when main did not answer", async () => {
    setup({}, async () => {
      throw new Error("bridge");
    });
    fireEvent.click(openButton());
    expect(await screen.findByText(WHATSAPP_DIALOG_TEXTS.failed)).toBeTruthy();
    // Choosing another text clears it.
    fireEvent.click(screen.getByRole("radio", { name: "Onay listesi" }));
    expect(screen.queryByText(WHATSAPP_DIALOG_TEXTS.failed)).toBeNull();
  });

  test("should refuse an empty or too long message under the field", async () => {
    const { invoke } = setup({ texts: [TEXTS[0]] });
    // One text: nothing to choose.
    expect(screen.queryByRole("radio")).toBeNull();
    fireEvent.change(message(), { target: { value: "   " } });
    fireEvent.click(openButton());
    expect(await screen.findByText(WHATSAPP_DIALOG_TEXTS.empty)).toBeTruthy();
    fireEvent.change(message(), {
      target: { value: "a".repeat(WHATSAPP_TEXT_MAX + 1) },
    });
    fireEvent.click(
      screen.getByRole("button", { name: WHATSAPP_DIALOG_TEXTS.copy })
    );
    expect(await screen.findByText(WHATSAPP_DIALOG_TEXTS.tooLong)).toBeTruthy();
    expect(invoke).not.toHaveBeenCalledWith(
      "external:whatsapp",
      expect.anything()
    );
  });

  test("should copy the text, and say so when the clipboard refuses", async () => {
    const success = vi.spyOn(toast, "success");
    const failure = vi.spyOn(toast, "error");
    const writeText = vi.fn<(text: string) => Promise<void>>(
      async () => undefined
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const onCopied = vi.fn();
    setup({ onCopied });
    const copy = screen.getByRole("button", {
      name: WHATSAPP_DIALOG_TEXTS.copy,
    });
    fireEvent.click(copy);
    await waitFor(() =>
      expect(onCopied).toHaveBeenCalledWith({
        id: "ready",
        text: TEXTS[0].text,
      })
    );
    expect(writeText).toHaveBeenCalledWith(TEXTS[0].text);
    expect(success).toHaveBeenCalledWith(WHATSAPP_DIALOG_TEXTS.copied);
    writeText.mockRejectedValueOnce(new Error("denied"));
    fireEvent.click(copy);
    await waitFor(() =>
      expect(failure).toHaveBeenCalledWith(WHATSAPP_DIALOG_TEXTS.copyFailed)
    );
    expect(onCopied).toHaveBeenCalledTimes(1);
  });

  test("should copy once while the copy is being noted", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    let noted: () => void = () => undefined;
    setup({
      onCopied: () =>
        new Promise<void>((resolve) => {
          noted = resolve;
        }),
    });
    const copy = screen.getByRole("button", {
      name: WHATSAPP_DIALOG_TEXTS.copy,
    });
    fireEvent.click(copy);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    fireEvent.click(copy);
    expect(copy.getAttribute("aria-busy")).toBe("true");
    noted();
    await waitFor(() =>
      expect(copy.getAttribute("aria-busy")).not.toBe("true")
    );
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  test("should copy without callbacks and open only with a mobile phone", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn(async () => undefined) },
      configurable: true,
    });
    const success = vi.spyOn(toast, "success");
    const { invoke } = setup({
      title: "Davet metni · Ayşe Yılmaz",
      recipient: { name: "Ayşe Yılmaz", phone: "0212 123 45 67" },
    });
    expect(screen.getByText("Davet metni · Ayşe Yılmaz")).toBeTruthy();
    expect(screen.getByText(WHATSAPP_DIALOG_TEXTS.noPhone)).toBeTruthy();
    expect(openButton().getAttribute("aria-disabled")).toBe("true");
    // Enter on the passive button does nothing either.
    fireEvent.click(openButton());
    fireEvent.click(
      screen.getByRole("button", { name: WHATSAPP_DIALOG_TEXTS.copy })
    );
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith(WHATSAPP_DIALOG_TEXTS.copied)
    );
    expect(invoke).not.toHaveBeenCalledWith(
      "external:whatsapp",
      expect.anything()
    );
  });

  test("should open without a callback", async () => {
    const { onClose } = setup();
    fireEvent.click(openButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  test("should open with an empty message when no ready text fits", async () => {
    const onOpened = vi.fn();
    const { invoke, onClose } = setup({ texts: [], onOpened });
    expect(screen.queryByRole("radio")).toBeNull();
    expect(message().value).toBe("");
    fireEvent.click(openButton());
    expect(await screen.findByText(WHATSAPP_DIALOG_TEXTS.empty)).toBeTruthy();
    expect(invoke).not.toHaveBeenCalledWith(
      "external:whatsapp",
      expect.anything()
    );
    fireEvent.change(message(), { target: { value: "Merhaba" } });
    fireEvent.click(openButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onOpened).toHaveBeenCalledWith({ id: "", text: "Merhaba" });
  });

  test("should ignore a choice that is not one of its texts", () => {
    setup();
    // ChipGroup answers null when the chosen chip is pressed again.
    fireEvent.click(screen.getByRole("radio", { name: "Aracınız hazır" }));
    expect(message().value).toBe(TEXTS[0].text);
  });
});
