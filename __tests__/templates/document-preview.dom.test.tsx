import { ToastHub } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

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
  test("shows the program's notice over the document", () => {
    preview({ notice: <button type="button">Yeni fiş kes</button> });
    const notice = screen.getByRole("button", { name: "Yeni fiş kes" });
    const frame = screen.getByTitle("Fatura 2026-0042 önizlemesi");
    expect(
      notice.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // The dialog still opens on Yazdır: Enter prints.
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Yazdır" })
    );
  });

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

  test("frames main's one-time address, a new one for a new document (2.4)", async () => {
    let n = 0;
    const loadPreview = vi.fn(
      async () => `hd-doc://preview/t${String((n += 1))}`
    );
    const view = preview({ loadPreview });
    // While main answers: a quiet box of the frame's size, no frame yet.
    expect(screen.queryByTitle("Fatura 2026-0042 önizlemesi")).toBeNull();
    await flush();
    const frame = screen.getByTitle("Fatura 2026-0042 önizlemesi");
    expect(frame.getAttribute("src")).toBe("hd-doc://preview/t1");
    expect(frame.getAttribute("sandbox")).toBe("");
    expect(frame.hasAttribute("srcdoc")).toBe(false);
    expect(loadPreview).toHaveBeenCalledWith(DOC.html);
    view.rerender(
      <AppKitProvider>
        <DocumentPreview
          isOpen
          onClose={vi.fn()}
          title="Fatura 2026-0042"
          document={{ ...DOC, html: "<p>İkinci</p>" }}
          fileName="Fatura 2026-0042"
          onPrint={vi.fn(async () => ({ printed: true, error: null }))}
          onSavePdf={vi.fn(async () => ({ fileName: null, error: null }))}
          loadPreview={loadPreview}
        />
      </AppKitProvider>
    );
    await flush();
    expect(
      screen.getByTitle("Fatura 2026-0042 önizlemesi").getAttribute("src")
    ).toBe("hd-doc://preview/t2");
    expect(loadPreview).toHaveBeenCalledTimes(2);
  });

  test("says when main could not open the preview, and asks nothing while closed", async () => {
    const loadPreview = vi.fn(async () => {
      throw new Error("refused");
    });
    const closed = preview({ loadPreview, isOpen: false });
    expect(loadPreview).not.toHaveBeenCalled();
    closed.unmount();
    preview({ loadPreview });
    await flush();
    expect(screen.getAllByText(/Önizleme açılamadı/).length).toBeGreaterThan(0);
  });

  test("drops an answer that came after the dialog closed", async () => {
    let answer: (url: string) => void = () => {};
    const late = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          answer = resolve;
        })
    );
    const failing = vi.fn(
      () =>
        new Promise<string>((_resolve, reject) => {
          fail = reject;
        })
    );
    let fail: (error: Error) => void = () => {};
    const first = preview({ loadPreview: late });
    first.unmount();
    answer("hd-doc://preview/late");
    const second = preview({ loadPreview: failing });
    second.unmount();
    fail(new Error("late"));
    await flush();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("writes a document without its scripts and under its own policy when there is no main (web)", () => {
    preview({
      document: {
        html: '<html><head><title>F</title></head><body onload="x()"><script>parent.x = 1</script><p onclick=\'y()\' style="color:red">F</p><script src="a.js"></script></body></html>',
      },
    });
    const srcdoc =
      screen.getByTitle("Fatura 2026-0042 önizlemesi").getAttribute("srcdoc") ??
      "";
    expect(srcdoc).not.toMatch(/<script|onload|onclick/iu);
    expect(srcdoc).toContain('style="color:red"');
    expect(srcdoc).toMatch(
      /<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';[^"]*script-src 'none'/u
    );
  });

  test("puts the policy first in a fragment without a head", () => {
    preview({ document: { html: "<p>Fiş</p>" } });
    expect(
      screen.getByTitle("Fatura 2026-0042 önizlemesi").getAttribute("srcdoc")
    ).toMatch(/^<meta http-equiv="Content-Security-Policy"[^>]*><p>Fiş<\/p>$/u);
  });
});

describe("DocumentPreview: a paper wider than the dialog (8.8)", () => {
  const frame = (): HTMLElement => screen.getByTitle(/Fatura 2026-0042/);
  const inWidth = (width: number): void => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      width
    );
  };
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("should draw A4 on its side smaller, and follow the dialog's width", () => {
    const observed: { resize: () => void } = { resize: () => undefined };
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(resize: () => void) {
          observed.resize = resize;
        }
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = disconnect;
      }
    );
    inWidth(581.26);
    const { unmount } = preview({
      document: { ...DOC, widthMm: 297, heightMm: 210 },
    });
    // 297 mm is 1122.52 px, and 40 around it.
    expect(frame().style.transform).toMatch(/^scale\(0\.5/);
    expect(parseFloat(frame().style.width)).toBeCloseTo(200, 1);
    inWidth(1400);
    act(() => observed.resize());
    expect(frame().style.transform).toBe("");
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  test("should leave a paper that fits, or whose size is not known, as it is", () => {
    inWidth(992);
    const { unmount } = preview();
    expect(frame().style.transform).toBe("");
    unmount();
    preview({ document: { html: DOC.html } });
    expect(frame().style.transform).toBe("");
  });
});
