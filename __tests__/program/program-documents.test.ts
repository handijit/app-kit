import { describe, expect, test, vi } from "vitest";

import {
  createDocumentHandlers,
  DOCUMENT_CSP,
  DOCUMENT_WINDOW_OPTIONS,
} from "../../lib/program/program-documents";
import {
  documentPdfSchema,
  documentPrintSchema,
} from "../../lib/program/program-contract";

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

/** The DevTools protocol of a window whose content is `heights` CSS px tall, one per receipt. */
const debuggerOf = (heights: readonly number[]) => {
  let isAttached = false;
  const answers = (nodeId: number): Record<string, unknown> => ({
    "Page.getLayoutMetrics": {
      cssContentSize: { height: heights.reduce((sum, h) => sum + h, 0) },
    },
    "DOM.getDocument": { root: { nodeId: 0 } },
    "DOM.querySelectorAll": { nodeIds: heights.map((_, index) => index) },
    "DOM.getBoxModel": { model: { height: heights[nodeId] } },
  });
  return {
    attach: () => {
      isAttached = true;
    },
    detach: () => {
      isAttached = false;
    },
    isAttached: () => isAttached,
    sendCommand: async (method: string, params?: Record<string, unknown>) =>
      answers(Number(params?.["nodeId"]))[method] ?? {},
  };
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

describe("a receipt roll's length", () => {
  /** What each channel is asked: parsed by its own schema, as the bridge does. */
  const sizes = async (
    request: Record<string, unknown>,
    heights: readonly number[]
  ) => {
    const { handlers, window } = setup();
    Object.assign(window.webContents, { debugger: debuggerOf(heights) });
    const asked = { html: DOC.html, title: "Fiş", ...request };
    expect(
      await handlers["document:print"](
        documentPrintSchema.parse(asked) as never,
        {} as never
      )
    ).toEqual({ printed: true, error: null });
    window.webContents.printToPDF.mockClear();
    expect(
      await handlers["document:save-pdf"](
        documentPdfSchema.parse({ ...asked, fileName: "fis" }) as never,
        {} as never
      )
    ).toMatchObject({ error: null });
    const print = window.webContents.print.mock.calls[0]?.[0] as {
      pageSize: { width: number; height: number };
    };
    const pdf = (
      window.webContents.printToPDF.mock.calls as unknown as [
        {
          pageSize: { width: number; height: number };
          preferCSSPageSize?: boolean;
        },
      ][]
    ).at(-1)?.[0];
    const mm = (inches = 0): number => Math.round(inches * 254) / 10;
    return {
      print: [print.pageSize.width / 1000, print.pageSize.height / 1000],
      pdf: [mm(pdf?.pageSize.width), mm(pdf?.pageSize.height)],
      isByRule: pdf?.preferCSSPageSize ?? false,
    };
  };

  test("sentinel: a receipt that says no height, or the theme's 297, is as long as its content", async () => {
    // 378 px is 100.1 mm, 1 mm to spare and the roll's 3 + 3 mm margins.
    const short = { print: [80, 107.1], pdf: [80, 107.1], isByRule: true };
    expect(await sizes({ widthMm: 80 }, [378])).toEqual(short);
    expect(await sizes({ widthMm: 80, heightMm: 297 }, [378])).toEqual(short);
    // Longer than 297 mm: still one page.
    expect(await sizes({ widthMm: 80, heightMm: 297 }, [1890])).toMatchObject({
      print: [80, 507.1],
      pdf: [80, 507.1],
    });
    expect(await sizes({ widthMm: 58 }, [378])).toMatchObject({
      pdf: [58, 107.1],
    });
    // Merged: the longest receipt's length, not all of theirs.
    expect(await sizes({ widthMm: 80 }, [200, 378, 100])).toEqual(short);
  });

  test("sentinel: a sheet without a height is A4's, and a sheet or label with one keeps it", async () => {
    const page = (width: number, height: number) => ({
      print: [width, height],
      pdf: [width, height],
      isByRule: false,
    });
    expect(await sizes({}, [378])).toEqual(page(210, 297));
    expect(await sizes({ widthMm: 210 }, [378])).toEqual(page(210, 297));
    expect(await sizes({ widthMm: 148, heightMm: 210 }, [378])).toEqual(
      page(148, 210)
    );
    expect(await sizes({ widthMm: 50, heightMm: 30 }, [378])).toEqual(
      page(50, 30)
    );
    expect(await sizes({ widthMm: 80, heightMm: 50 }, [378])).toEqual(
      page(80, 50)
    );
  });

  test("should say so when no window opens or the roll cannot be measured", async () => {
    const { handlers } = setup();
    const roll = documentPrintSchema.parse({
      html: "x",
      title: "Fiş",
      widthMm: 80,
    });
    expect(
      await handlers["document:print"](roll as never, {} as never)
    ).toMatchObject({ printed: false, error: expect.any(String) });
    const closed = createDocumentHandlers({
      createWindow: () => {
        throw new Error("no window");
      },
      dialog: {
        showSaveDialog: async () => ({ canceled: false, filePath: "/d/a.pdf" }),
      },
      window: () => "main",
      documentsFolder: () => "/d",
      writeFile: async () => undefined,
      previewDocument: () => "hd-doc://preview/x",
    });
    expect(
      await closed["document:print"](roll as never, {} as never)
    ).toMatchObject({ printed: false, error: expect.any(String) });
    expect(
      await closed["document:save-pdf"](
        { ...roll, fileName: "a" } as never,
        {} as never
      )
    ).toMatchObject({ fileName: null, error: expect.any(String) });
  });
});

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
    expect(failing.window.destroy).toHaveBeenCalled();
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
