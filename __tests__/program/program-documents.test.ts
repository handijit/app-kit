import { describe, expect, test, vi } from "vitest";

import {
  createDocumentHandlers,
  DOCUMENT_CSP,
  DOCUMENT_WINDOW_OPTIONS,
} from "../../lib/program/program-documents";

type Printed = { success: boolean; reason: string };

const fakeWindow = (
  printed: Printed = { success: true, reason: "" },
  failLoad = false
) => {
  const listeners: Record<
    string,
    (event: { preventDefault: () => void }) => void
  > = {};
  let openHandler: (() => { action: "deny" }) | null = null;
  const window = {
    loadURL: vi.fn(async (url: string) => {
      if (failLoad) throw new Error("load failed");
      void url;
    }),
    destroy: vi.fn(),
    webContents: {
      on: vi.fn(
        (
          event: string,
          listener: (event: { preventDefault: () => void }) => void
        ) => {
          listeners[event] = listener;
        }
      ),
      setWindowOpenHandler: vi.fn((handler: () => { action: "deny" }) => {
        openHandler = handler;
      }),
      print: vi.fn(
        (
          _options: unknown,
          callback: (success: boolean, reason: string) => void
        ) => callback(printed.success, printed.reason)
      ),
      printToPDF: vi.fn(async () => new Uint8Array([37, 80, 68, 70])),
    },
  };
  return { window, listeners, openHandler: () => openHandler };
};

const setup = (
  options: {
    printed?: Printed;
    failLoad?: boolean;
    saveTo?: string | null;
    failWrite?: boolean;
  } = {}
) => {
  const fake = fakeWindow(options.printed, options.failLoad);
  const writeFile = vi.fn(async () => {
    if (options.failWrite) throw new Error("disk full");
  });
  const dialog = {
    showSaveDialog: vi.fn<
      (
        window: unknown,
        options: unknown
      ) => Promise<{ canceled: boolean; filePath?: string }>
    >(async () =>
      options.saveTo === null
        ? { canceled: true }
        : {
            canceled: false,
            filePath: options.saveTo ?? "/Users/a/Documents/S0001.pdf",
          }
    ),
  };
  const handlers = createDocumentHandlers({
    createWindow: vi.fn(() => fake.window),
    dialog,
    window: () => "main",
    documentsFolder: () => "/Users/a/Documents",
    writeFile,
    previewDocument: (html: string) =>
      `hd-doc://preview/${String(html.length)}`,
  });
  return { ...fake, handlers, dialog, writeFile };
};

const DOC = {
  html: "<html><head></head><body>Fiş</body></html>",
  title: "Fiş",
  widthMm: 80,
  heightMm: 200,
};

describe("the document channels", () => {
  test("should keep the hidden window sandboxed, script-free and in place", async () => {
    expect(DOCUMENT_WINDOW_OPTIONS).toMatchObject({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        javascript: false,
      },
    });
    const { handlers, window, listeners, openHandler } = setup();
    expect(await handlers["document:print"](DOC as never, {} as never)).toEqual(
      { printed: true, error: null }
    );
    const url = decodeURIComponent(
      String(window.loadURL.mock.calls[0]?.[0]).replace(
        "data:text/html;charset=utf-8,",
        ""
      )
    );
    expect(url).toContain(`content="${DOCUMENT_CSP}"`);
    expect(url.indexOf("Content-Security-Policy")).toBeLessThan(
      url.indexOf("Fiş")
    );
    const preventDefault = vi.fn();
    listeners["will-navigate"]?.({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(openHandler()?.()).toEqual({ action: "deny" });
    expect(window.webContents.print.mock.calls[0]?.[0]).toEqual({
      silent: false,
      printBackground: true,
      pageSize: { width: 80_000, height: 200_000 },
    });
    expect(window.destroy).toHaveBeenCalled();
  });

  test("should wrap a fragment in a document and read a cancel as no error", async () => {
    const { handlers, window } = setup({
      printed: { success: false, reason: "Print job canceled" },
    });
    expect(
      await handlers["document:print"](
        { ...DOC, html: "<p>Etiket</p>" } as never,
        {} as never
      )
    ).toEqual({
      printed: false,
      error: null,
    });
    expect(
      decodeURIComponent(String(window.loadURL.mock.calls[0]?.[0]))
    ).toContain("<!doctype html><html><head><meta");
  });

  test("should say why printing failed", async () => {
    expect(
      await setup({
        printed: { success: false, reason: "Printer error" },
      }).handlers["document:print"](DOC as never, {} as never)
    ).toMatchObject({
      printed: false,
      error: expect.stringContaining("yazdırılamadı"),
    });
    const failing = setup({ failLoad: true });
    expect(
      await failing.handlers["document:print"](DOC as never, {} as never)
    ).toMatchObject({ printed: false });
    expect(failing.window.destroy).not.toHaveBeenCalled();
  });

  test("should save a PDF at the page size where the user chooses", async () => {
    const { handlers, dialog, window, writeFile } = setup();
    expect(
      await handlers["document:save-pdf"](
        { ...DOC, fileName: "../S0001 Fiş" } as never,
        {} as never
      )
    ).toEqual({
      fileName: "S0001.pdf",
      error: null,
    });
    expect(dialog.showSaveDialog).toHaveBeenCalledWith(
      "main",
      expect.objectContaining({
        defaultPath: "/Users/a/Documents/S0001 Fiş.pdf",
      })
    );
    expect(window.webContents.printToPDF).toHaveBeenCalledWith({
      printBackground: true,
      pageSize: { width: 80 / 25.4, height: 200 / 25.4 },
      margins: { marginType: "none" },
    });
    expect(writeFile).toHaveBeenCalledWith(
      "/Users/a/Documents/S0001.pdf",
      expect.any(Uint8Array)
    );
    expect(window.destroy).toHaveBeenCalled();
  });

  test("should keep a pdf name, give a nameless one a name, and read a cancel as no error", async () => {
    const named = setup({ saveTo: null });
    expect(
      await named.handlers["document:save-pdf"](
        { ...DOC, fileName: "fatura.PDF" } as never,
        {} as never
      )
    ).toEqual({
      fileName: null,
      error: null,
    });
    expect(named.dialog.showSaveDialog.mock.calls[0]?.[1]).toMatchObject({
      defaultPath: "/Users/a/Documents/fatura.PDF",
    });
    const nameless = setup({ saveTo: null });
    await nameless.handlers["document:save-pdf"](
      { ...DOC, fileName: '<>:"|?*\u0001' } as never,
      {} as never
    );
    expect(nameless.dialog.showSaveDialog.mock.calls[0]?.[1]).toMatchObject({
      defaultPath: "/Users/a/Documents/belge.pdf",
    });
  });

  test("should name the hidden window after the file when the request has no title", async () => {
    const { handlers } = setup();
    const created: string[] = [];
    const named = createDocumentHandlers({
      createWindow: (title) => {
        created.push(title);
        return fakeWindow().window;
      },
      dialog: {
        showSaveDialog: async () => ({ canceled: false, filePath: "/d/a.pdf" }),
      },
      window: () => "main",
      documentsFolder: () => "/d",
      writeFile: async () => undefined,
      previewDocument: () => "hd-doc://preview/x",
    });
    void handlers;
    await named["document:save-pdf"](
      { html: "<p>a</p>", fileName: "a", widthMm: 210, heightMm: 297 } as never,
      {} as never
    );
    expect(created).toEqual(["a"]);
  });

  test("should say why a PDF could not be saved", async () => {
    expect(
      await setup({ failWrite: true }).handlers["document:save-pdf"](
        { ...DOC, fileName: "a" } as never,
        {} as never
      )
    ).toMatchObject({
      fileName: null,
      error: expect.stringContaining("PDF kaydedilemedi"),
    });
    expect(
      await setup({ failLoad: true }).handlers["document:save-pdf"](
        { ...DOC, fileName: "a" } as never,
        {} as never
      )
    ).toMatchObject({
      fileName: null,
    });
  });

  test("should answer the preview's one-time address from main (2.4)", async () => {
    const { handlers } = setup();
    expect(
      await handlers["document:preview"]({ html: "<p>Fiş</p>" }, {} as never)
    ).toEqual({ url: "hd-doc://preview/10" });
  });
});
