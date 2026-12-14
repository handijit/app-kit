import {
  Alert,
  Button,
  Modal,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useRef, useState } from "react";
import type { ReactElement } from "react";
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
  testId?: string;
};

/** The preview's height: enough for an A4 page at the dialog's width, never past the window. */
const FRAME_HEIGHT = "min(70vh, 1123px)";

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
  testId,
}: DocumentPreviewProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.document;
  const [busy, setBusy] = useState<"print" | "pdf" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The dialog opens on its one action: Enter prints.
  const printRef = useRef<HTMLButtonElement>(null);
  const size = { widthMm: document.widthMm, heightMm: document.heightMm };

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
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            onClick={onClose}
          >
            {words.close}
          </Button>
          <Button
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            startIcon={<FileEarmarkPdf aria-hidden="true" />}
            isLoading={busy === "pdf"}
            onClick={savePdf}
          >
            {words.savePdf}
          </Button>
          <Button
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
        {problem !== null && (
          <div role="alert">
            <Alert tone="danger">{problem}</Alert>
          </div>
        )}
        <iframe
          className="hd-document-preview__frame"
          title={words.preview(title)}
          sandbox=""
          srcDoc={document.html}
          style={{ height: FRAME_HEIGHT }}
        />
      </div>
    </Modal>
  );
};

export type { DocumentPreviewProps, PdfAnswer, PreviewDocument, PrintAnswer };
export { DocumentPreview };
