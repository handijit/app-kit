import {
  Alert,
  Button,
  Modal,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { FileEarmarkPdf, Printer } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

/** A document to show and print: doc-template's `PrintableDocument` (its HTML and page size). */
type PreviewDocument = {
  html: string;
  widthMm?: number;
  heightMm?: number;
};

/** What main answered a print: whether it went to the printer, or why not (one sentence). */
type PrintAnswer = { printed: boolean; error: string | null };
/** What main answered a PDF save: the file's name, null when the user cancelled, or why not. */
type PdfAnswer = { fileName: string | null; error: string | null };

type DocumentPreviewProps = {
  isOpen: boolean;
  onClose: () => void;
  /** The document's name ("Fatura 2026-0042"). */
  title: string;
  document: PreviewDocument;
  /** The PDF's suggested file name, without a folder ("Fatura 2026-0042"). */
  fileName: string;
  /** Prints it (`client.documents.print`, or `useDocumentActions().onPrint`). */
  onPrint: (request: {
    html: string;
    title: string;
    widthMm?: number;
    heightMm?: number;
  }) => Promise<PrintAnswer>;
  /** Saves it as a PDF (`client.documents.savePdf`, or `useDocumentActions().onSavePdf`). */
  onSavePdf: (request: {
    html: string;
    fileName: string;
    widthMm?: number;
    heightMm?: number;
  }) => Promise<PdfAnswer>;
  /**
   * The document's preview address from main (2.4, `client.documents.preview` or
   * `useDocumentActions().loadPreview`): served with the document's own policy, so its inline
   * styles apply under the program's `style-src 'self'`. Without it (a web page) the document is
   * written into the frame without its scripts, under its own policy.
   */
  loadPreview?: (html: string) => Promise<string>;
  /**
   * What the program says over the document: the record changed after the slip was issued, with the
   * button that issues a new one (`<Alert action>`).
   */
  notice?: ReactNode;
  testId?: string;
};

/** A document shown in place (no `loadPreview`): its styles and `data:` images, nothing else. */
const INLINE_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; script-src 'none'; base-uri 'none'; form-action 'none'";

/**
 * The document for a `srcdoc` frame: its scripts and event attributes removed and its own policy
 * first in it (the sandbox runs none anyway; this keeps a script out of the markup too).
 */
const inlineDocument = (html: string): string => {
  const cleaned = html
    .replace(/<script\b[\s\S]*?(?:<\/script\s*>|$)/giu, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/giu, "");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${INLINE_POLICY}">`;
  return /<head[^>]*>/iu.test(cleaned)
    ? cleaned.replace(/<head[^>]*>/iu, (head) => `${head}${meta}`)
    : `${meta}${cleaned}`;
};

/** The preview's height: enough for an A4 page at the dialog's width, never past the window. */
const FRAME_HEIGHT = "min(70vh, 1123px)";
const PX_PER_MM = 96 / 25.4;
/** What the browser keeps around the paper in the frame: its scroll bar and a little ground. */
const PAPER_GROUND = 40;

/**
 * The document's frame (8.8). A paper wider than the dialog (A4 on its side) is drawn smaller, so
 * its right edge is in sight; one that fits keeps its size.
 */
const DocumentFrame = ({
  widthMm,
  ...frame
}: {
  widthMm: number | undefined;
  title: string;
  src?: string;
  srcDoc?: string;
}): ReactElement => {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (box === null) return undefined;
    const measure = (): void => setRoom(box.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  const paper = widthMm === undefined ? 0 : widthMm * PX_PER_MM + PAPER_GROUND;
  const scale = room === null || room === 0 ? 1 : Math.min(1, room / paper);
  return (
    <div
      ref={setBox}
      className="hd-document-preview__frame"
      style={{ height: FRAME_HEIGHT }}
    >
      <iframe
        {...frame}
        className="hd-document-preview__paper"
        sandbox=""
        style={
          scale === 1
            ? undefined
            : {
                width: `${String(100 / scale)}%`,
                height: `${String(100 / scale)}%`,
                transform: `scale(${String(scale)})`,
              }
        }
      />
    </div>
  );
};

/**
 * "Belge önizleme" (1.10, TASARIM §3): the document as it prints, page by page, in the 1040px
 * dialog, with Yazdır, PDF kaydet and Kapat. The document runs no script (a sandboxed frame);
 * main prints it and saves the PDF; a failure is shown as main's one sentence.
 */
const DocumentPreview = ({
  isOpen,
  onClose,
  title,
  document,
  fileName,
  onPrint,
  onSavePdf,
  loadPreview,
  notice,
  testId,
}: DocumentPreviewProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.document;
  const [busy, setBusy] = useState<"print" | "pdf" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The dialog opens on its one action: Enter prints.
  const printRef = useRef<HTMLButtonElement>(null);
  const size = { widthMm: document.widthMm, heightMm: document.heightMm };
  // Main's one-time address of this document while the dialog is open; a new one each time.
  const [address, setAddress] = useState<{ html: string; url: string } | null>(
    null
  );
  useEffect(() => {
    if (!isOpen || loadPreview === undefined) return;
    let isCurrent = true;
    void loadPreview(document.html).then(
      (url) => {
        if (isCurrent) setAddress({ html: document.html, url });
      },
      () => {
        if (isCurrent) setProblem(words.previewFailed);
      }
    );
    return () => {
      isCurrent = false;
    };
  }, [isOpen, loadPreview, document.html, words.previewFailed]);
  const frameUrl =
    address !== null && address.html === document.html ? address.url : null;

  // One action at a time: a click while main works is ignored (TASARIM §8), never a passive
  // button without its reason.
  const print = (): void => {
    if (busy !== null) return;
    setBusy("print");
    setProblem(null);
    void onPrint({ html: document.html, title, ...size })
      .then((answer) => {
        if (answer.error !== null) setProblem(answer.error);
        else if (answer.printed) toast.success(words.printed);
      })
      .finally(() => setBusy(null));
  };

  const savePdf = (): void => {
    if (busy !== null) return;
    setBusy("pdf");
    setProblem(null);
    void onSavePdf({ html: document.html, fileName, ...size })
      .then((answer) => {
        if (answer.error !== null) setProblem(answer.error);
        else if (answer.fileName !== null)
          toast.success(words.saved(answer.fileName));
      })
      .finally(() => setBusy(null));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      closeLabel={words.close}
      size="document"
      initialFocus={printRef}
      testId={testId}
      footer={
        <>
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            onClick={onClose}
          >
            {words.close}
          </Button>
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            startIcon={<FileEarmarkPdf aria-hidden="true" />}
            isLoading={busy === "pdf"}
            onClick={savePdf}
          >
            {words.savePdf}
          </Button>
          <Button
            type="button"
            ref={printRef}
            variant={UIVariant.PRIMARY}
            size={UISize.MEDIUM}
            startIcon={<Printer aria-hidden="true" />}
            isLoading={busy === "print"}
            onClick={print}
          >
            {words.print}
          </Button>
        </>
      }
    >
      <div className="hd-document-preview">
        {problem !== null && <Alert tone="danger">{problem}</Alert>}
        {notice}
        {loadPreview === undefined ? (
          <DocumentFrame
            title={words.preview(title)}
            srcDoc={inlineDocument(document.html)}
            widthMm={document.widthMm}
          />
        ) : frameUrl === null ? (
          <div
            className="hd-document-preview__frame"
            aria-busy="true"
            style={{ height: FRAME_HEIGHT }}
          />
        ) : (
          <DocumentFrame
            key={frameUrl}
            title={words.preview(title)}
            src={frameUrl}
            widthMm={document.widthMm}
          />
        )}
      </div>
    </Modal>
  );
};

export type { DocumentPreviewProps, PdfAnswer, PreviewDocument, PrintAnswer };
export { DocumentPreview };
