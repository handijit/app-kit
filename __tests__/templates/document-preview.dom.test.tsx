import { ToastHub } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider, DocumentPreview } from "../../lib/react";
import type { DocumentPreviewProps } from "../../lib/react";
import { expectNoRawKeys } from "./guards";

const DOC = {
  html: "<html><body><section class='hd-sheet'>Fatura</section></body></html>",
  widthMm: 210,
  heightMm: 297,
};

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const preview = (props: Partial<DocumentPreviewProps> = {}) =>
  render(
    <AppKitProvider>
      <DocumentPreview
        isOpen
        onClose={vi.fn()}
        title="Fatura 2026-0042"
        document={DOC}
        fileName="Fatura 2026-0042"
        onPrint={vi.fn(async () => ({ printed: true, error: null }))}
        onSavePdf={vi.fn(async () => ({
          fileName: "Fatura 2026-0042.pdf",
          error: null,
        }))}
        testId="p"
        {...props}
      />
      <ToastHub />
    </AppKitProvider>
  );

describe("DocumentPreview (1.10)", () => {
  test("ignores a second action while main works, then takes the next one", async () => {
    let finish: (answer: { printed: boolean; error: null }) => void = () => {};
    const onPrint = vi.fn(
      () =>
        new Promise<{ printed: boolean; error: null }>((resolve) => {
          finish = resolve;
        })
    );
    const onSavePdf = vi.fn(async () => ({ fileName: null, error: null }));
    preview({ onPrint, onSavePdf });

    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    fireEvent.click(screen.getByRole("button", { name: "PDF kaydet" }));
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(onSavePdf).not.toHaveBeenCalled();
    await act(async () => {
      finish({ printed: true, error: null });
      await Promise.resolve();
    });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "PDF kaydet" }));
    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    expect(onSavePdf).toHaveBeenCalledTimes(1);
    expect(onPrint).toHaveBeenCalledTimes(1);
    await flush();
  });

  test("shows the document in a sandboxed 1040px dialog and prints it with its page size", async () => {
    const onPrint = vi.fn(async () => ({ printed: true, error: null }));
    const onSavePdf = vi.fn(async () => ({
      fileName: "Fatura 2026-0042.pdf",
      error: null,
    }));
    const onClose = vi.fn();
    preview({ onPrint, onSavePdf, onClose });

    expect(screen.getByTestId("p").className).toContain("modal--document");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Yazdır" })
    );
    const frame = screen.getByTitle("Fatura 2026-0042 önizlemesi");
    expect(frame.getAttribute("sandbox")).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    await flush();
    expect(onPrint).toHaveBeenCalledWith({
      html: DOC.html,
      title: "Fatura 2026-0042",
      widthMm: 210,
      heightMm: 297,
    });
    expect(screen.getAllByText("Yazıcıya gönderildi.").length).toBeGreaterThan(
      0
    );
    fireEvent.click(screen.getByRole("button", { name: "PDF kaydet" }));
    await flush();
    expect(onSavePdf).toHaveBeenCalledWith({
      html: DOC.html,
      fileName: "Fatura 2026-0042",
      widthMm: 210,
      heightMm: 297,
    });
    expect(
      screen.getByText("PDF kaydedildi: Fatura 2026-0042.pdf")
    ).toBeTruthy();
    expectNoRawKeys();
    // Every button: Yazdır and PDF kaydet above, Kapat (and the dialog's own close) here.
    fireEvent.click(
      screen.getAllByRole("button", { name: "Kapat" })[1] as HTMLElement
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("shows main's one sentence on a failure, and nothing on a cancel", async () => {
    preview({
      onPrint: vi.fn(async () => ({
        printed: false,
        error: "Yazıcı bulunamadı. Yazıcıyı açıp yeniden deneyin.",
      })),
      onSavePdf: vi.fn(async () => ({ fileName: null, error: null })),
    });

    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    await flush();
    expect(
      (
        document.querySelector(
          ".hd-document-preview [role='alert']"
        ) as HTMLElement
      ).textContent
    ).toBe("Yazıcı bulunamadı. Yazıcıyı açıp yeniden deneyin.");
    fireEvent.click(screen.getByRole("button", { name: "PDF kaydet" }));
    await flush();
    expect(
      document.querySelector(".hd-document-preview [role='alert']")
    ).toBeNull();
  });

  test("a PDF error and a print the user cancelled", async () => {
    preview({
      onPrint: vi.fn(async () => ({ printed: false, error: null })),
      onSavePdf: vi.fn(async () => ({
        fileName: null,
        error: "Dosya yazılamadı.",
      })),
    });

    const notices = screen.queryAllByText("Yazıcıya gönderildi.").length;
    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    await flush();
    expect(screen.queryAllByText("Yazıcıya gönderildi.")).toHaveLength(notices);
    fireEvent.click(screen.getByRole("button", { name: "PDF kaydet" }));
    await flush();
    expect(
      (
        document.querySelector(
          ".hd-document-preview [role='alert']"
        ) as HTMLElement
      ).textContent
    ).toBe("Dosya yazılamadı.");
  });
});
