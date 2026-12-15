import { basename, join } from "node:path";

import type { Handlers } from "@handijitcom/electron/main";
import type { z } from "zod";

import type {
  documentPdfSchema,
  documentPrintSchema,
  PROGRAM_CONTRACT,
} from "./program-contract";

type PrintRequest = z.infer<typeof documentPrintSchema>;
type PdfRequest = z.infer<typeof documentPdfSchema>;

/** The part of a hidden `BrowserWindow` a document is printed from. */
type DocumentWindow = {
  readonly loadURL: (url: string) => Promise<void>;
  readonly destroy: () => void;
  readonly webContents: {
    readonly on: (
      event: "will-navigate",
      listener: (event: { preventDefault: () => void }) => void
    ) => void;
    readonly setWindowOpenHandler: (handler: () => { action: "deny" }) => void;
    readonly print: (
      options: {
        silent: boolean;
        printBackground: boolean;
        pageSize: { width: number; height: number };
      },
      callback: (success: boolean, failureReason: string) => void
    ) => void;
    readonly printToPDF: (options: {
      printBackground: boolean;
      pageSize: { width: number; height: number };
      margins: { marginType: "none" };
    }) => Promise<Uint8Array>;
  };
};

/** What the document handlers reach. */
type DocumentHandlersOptions<Window> = {
  /** A hidden, sandboxed window without JavaScript (`DOCUMENT_WINDOW_OPTIONS`). */
  readonly createWindow: (title: string) => DocumentWindow;
  readonly dialog: {
    readonly showSaveDialog: (
      window: Window,
      options: {
        title: string;
        defaultPath: string;
        filters: { name: string; extensions: string[] }[];
      }
    ) => Promise<{ canceled: boolean; filePath?: string }>;
  };
  /** The program's window, the save dialog's parent. */
  readonly window: () => Window;
  /** The user's Documents folder, where the save dialog opens. */
  readonly documentsFolder: () => string;
  readonly writeFile: (path: string, bytes: Uint8Array) => Promise<void>;
  /** The preview's one-time address (`startApp`'s `previewDocument`, electron 1.7). */
  readonly previewDocument: (html: string) => string;
};

/** The hidden window's options: no Node, sandboxed, isolated, no script. */
const DOCUMENT_WINDOW_OPTIONS = Object.freeze({
  show: false,
  webPreferences: Object.freeze({
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    javascript: false,
  }),
});

/** The document's own policy: nothing loads from outside it. */
const DOCUMENT_CSP =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:";

const MICRONS_PER_MM = 1000;
const MM_PER_INCH = 25.4;

const PRINT_FAILED =
  "Belge yazdırılamadı. Yazıcının açık ve bağlı olduğunu kontrol edip yeniden deneyin.";
const PDF_FAILED =
  "PDF kaydedilemedi. Seçtiğiniz klasöre yazılabildiğini ve diskte yer olduğunu kontrol edip yeniden deneyin.";

/** The document's HTML with its policy first in the head. */
const withPolicy = (html: string): string => {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${DOCUMENT_CSP}">`;
  return /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (head) => `${head}${meta}`)
    : `<!doctype html><html><head>${meta}</head><body>${html}</body></html>`;
};

/** Characters no file name on Windows or macOS may hold. */
const FORBIDDEN = '<>:"/\\|?*';

/** A file name the user may keep: no folder, no forbidden character, `.pdf` at the end. */
const pdfName = (name: string): string => {
  const base =
    [...basename(name)]
      .filter((char) => char.charCodeAt(0) >= 32 && !FORBIDDEN.includes(char))
      .join("")
      .trim() || "belge";
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
};

/** Opens the document in a hidden window that cannot navigate or open another. */
const openDocument = async (
  createWindow: DocumentHandlersOptions<unknown>["createWindow"],
  title: string,
  html: string
): Promise<DocumentWindow> => {
  const window = createWindow(title);
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  await window.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(withPolicy(html))}`
  );
  return window;
};

/**
 * The built-in document channels every program gets (`document:print`, `document:save-pdf`): a
 * document's HTML (doc-template's) printed through the system's print dialog, the printer chosen
 * there, or saved as a PDF where the user chooses, both at the document's page size in
 * millimetres (A4 210 × 297 unless given: an 80 mm receipt, a label). Neither writes the
 * program's data, so the read-only mode keeps them open (ORTAK section 11).
 */
const createDocumentHandlers = <Window>({
  createWindow,
  dialog,
  window,
  documentsFolder,
  writeFile,
  previewDocument,
}: DocumentHandlersOptions<Window>): Pick<
  Handlers<typeof PROGRAM_CONTRACT>,
  "document:print" | "document:save-pdf" | "document:preview"
> => ({
  "document:preview": ({ html }) => ({ url: previewDocument(html) }),
  "document:print": async ({
    html,
    title,
    widthMm,
    heightMm,
  }: PrintRequest): Promise<{ printed: boolean; error: string | null }> => {
    let document: DocumentWindow | null = null;
    try {
      document = await openDocument(createWindow as never, title, html);
      const opened = document;
      return await new Promise((done) => {
        opened.webContents.print(
          {
            silent: false,
            printBackground: true,
            pageSize: {
              width: widthMm * MICRONS_PER_MM,
              height: heightMm * MICRONS_PER_MM,
            },
          },
          (success, reason) =>
            done(
              success
                ? { printed: true, error: null }
                : {
                    printed: false,
                    error: /cancel/i.test(reason) ? null : PRINT_FAILED,
                  }
            )
        );
      });
    } catch {
      return { printed: false, error: PRINT_FAILED };
    } finally {
      document?.destroy();
    }
  },
  "document:save-pdf": async ({
    html,
    title,
    fileName,
    widthMm,
    heightMm,
  }: PdfRequest): Promise<{
    fileName: string | null;
    error: string | null;
  }> => {
    const chosen = await dialog.showSaveDialog(window(), {
      title: "PDF olarak kaydedin",
      defaultPath: join(documentsFolder(), pdfName(fileName)),
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (chosen.canceled || chosen.filePath === undefined)
      return { fileName: null, error: null };
    let document: DocumentWindow | null = null;
    try {
      document = await openDocument(
        createWindow as never,
        title ?? fileName,
        html
      );
      const bytes = await document.webContents.printToPDF({
        printBackground: true,
        pageSize: {
          width: widthMm / MM_PER_INCH,
          height: heightMm / MM_PER_INCH,
        },
        margins: { marginType: "none" },
      });
      await writeFile(chosen.filePath, bytes);
      return { fileName: basename(chosen.filePath), error: null };
    } catch {
      return { fileName: null, error: PDF_FAILED };
    } finally {
      document?.destroy();
    }
  },
});

export type { DocumentHandlersOptions, DocumentWindow };
export { createDocumentHandlers, DOCUMENT_CSP, DOCUMENT_WINDOW_OPTIONS };
