import { isProgramRefusal } from "@handijitcom/app-kit";
import type {
  ProgramOutputItem,
  ProgramPrintable,
  ProgramSavedFile,
} from "@handijitcom/app-kit";
import { DocumentPreview, useReadOnly } from "@handijitcom/app-kit/react";
import { toast } from "@handijitcom/ui";
import { createContext, useContext, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useDocumentActions } from "../use-document-actions";

/** A document waiting to be shown, and what it was rendered of (nothing for one laid out elsewhere). */
type Queued = {
  readonly document: ProgramPrintable;
  readonly items: readonly ProgramOutputItem[];
};

/** What a screen does with a record's outputs. */
type Printouts = {
  /** Shows a document as it prints (Yazdır, PDF kaydet, Kapat). */
  readonly print: (item: ProgramOutputItem) => Promise<void>;
  /** Shows several one after the other, each on its own paper (a receipt, then its label). */
  readonly printAll: (items: readonly ProgramOutputItem[]) => Promise<void>;
  /** Shows several as one document, printed in one go (the invoices ticked in a list). */
  readonly printMerged: (items: readonly ProgramOutputItem[]) => Promise<void>;
  /** Shows a document the data process laid out itself (a shelf label). */
  readonly show: (document: ProgramPrintable) => void;
  /** Writes an output's tables to an Excel file and says where. */
  readonly excel: (item: Omit<ProgramOutputItem, "layout">) => Promise<void>;
  /** Saves the file an operation makes (an e-invoice's XML) and says where. */
  readonly saveFile: (request: {
    readonly channel: string;
    readonly input?: unknown;
    readonly title?: string;
  }) => Promise<void>;
};

const PRINTOUT_TEXTS = Object.freeze({
  renderFailed: "Belge hazırlanamadı. Yeniden deneyin.",
  fileFailed: "Dosya yazılamadı. Yeniden deneyin.",
  saved: (fileName: string) => `${fileName} kaydedildi.`,
  keepFailed: "Belge verildi ama kopyası saklanamadı. Yeniden yazdırın.",
});

const PrintoutContext = createContext<Printouts | null>(null);
/** Apart from `PrintoutContext`: a count that moves must not draw every screen that prints. */
const KeptContext = createContext<number | null>(null);

/**
 * Yazdır, toplu yazdır and Excel over main's output channels (7.2), for every screen under it: the
 * documents wait in a queue and are shown one after the other in `DocumentPreview`. A refusal is
 * said in its own sentence. `ProgramFrame` brings it over the open tabs (8.35), so a notice's "Yazdır"
 * prints when the tab it came from is closed or behind another.
 *
 * A document only looked at follows its record. Once it is printed or saved as a PDF it was handed
 * out: the engine's `outputs.keep` (`{ items, by }`, `by` 8.24: `print` or `pdf`) keeps it as it was
 * given, and `useKeptPrintouts` counts it. An engine without that operation keeps its documents
 * itself; a read-only program keeps nothing.
 */
const PrintoutProvider = ({
  texts,
  children,
}: {
  texts?: OwnTexts<typeof PRINTOUT_TEXTS>;
  children: ReactNode;
}): ReactElement => {
  const client = useProgramClient();
  const { onPrint, onSavePdf, loadPreview } = useDocumentActions();
  const isReadOnly = useReadOnly() !== null;
  const [queue, setQueue] = useState<readonly Queued[]>([]);
  // Each document has its own preview: one's failure does not stand over the next.
  const [shown, setShown] = useState(0);
  const [kept, setKept] = useState(0);
  const [first] = queue;
  const preview = first?.document ?? null;
  const keep = async (by: "pdf" | "print"): Promise<void> => {
    if (isReadOnly || first === undefined || first.items.length === 0) return;
    const { keepFailed } = withOwnTexts(PRINTOUT_TEXTS, texts);
    try {
      const answer = await client.call("outputs.keep", {
        items: first.items,
        by,
      });
      if (!isProgramRefusal(answer)) setKept((count) => count + 1);
      else if (answer.details?.["reason"] !== "channelUnknown")
        toast.error(answer.message);
    } catch (error) {
      toast.error(sayError(error, keepFailed));
    }
  };
  const value = useMemo((): Printouts => {
    const words = withOwnTexts(PRINTOUT_TEXTS, texts);
    const add = (
      document: ProgramPrintable,
      items: readonly ProgramOutputItem[]
    ): void => setQueue((current) => [...current, { document, items }]);
    const render = async (
      items: readonly ProgramOutputItem[]
    ): Promise<void> => {
      try {
        const { document, error } = await client.outputs.render(items);
        if (document === null) toast.error(error ?? words.renderFailed);
        else add(document, items);
      } catch (error) {
        toast.error(sayError(error, words.renderFailed));
      }
    };
    const save = async (
      ask: () => Promise<ProgramSavedFile>
    ): Promise<void> => {
      try {
        const { fileName, error } = await ask();
        if (error !== null) toast.error(error);
        else if (fileName !== null) toast.success(words.saved(fileName));
      } catch (error) {
        toast.error(sayError(error, words.fileFailed));
      }
    };
    return {
      print: (item) => render([item]),
      printAll: async (items) => {
        for (const item of items) await render([item]);
      },
      printMerged: async (items) => {
        if (items.length > 0) await render(items);
      },
      show: (document) => add(document, []),
      excel: (item) => save(() => client.outputs.excel(item)),
      saveFile: (request) => save(() => client.outputs.saveFile(request)),
    };
  }, [client, texts]);
  return (
    <PrintoutContext.Provider value={value}>
      <KeptContext.Provider value={kept}>{children}</KeptContext.Provider>
      {preview === null ? null : (
        <DocumentPreview
          key={shown}
          isOpen
          onClose={() => {
            setQueue((current) => current.slice(1));
            setShown((count) => count + 1);
          }}
          title={preview.title}
          document={{
            html: preview.html,
            widthMm: preview.widthMm,
            ...(preview.heightMm === undefined
              ? {}
              : { heightMm: preview.heightMm }),
          }}
          fileName={preview.fileName ?? preview.title}
          onPrint={async (document) => {
            const answer = await onPrint(document);
            if (answer.printed) await keep("print");
            return answer;
          }}
          onSavePdf={async (document) => {
            const answer = await onSavePdf(document);
            if (answer.fileName !== null) await keep("pdf");
            return answer;
          }}
          loadPreview={loadPreview}
          testId="document-preview"
        />
      )}
    </PrintoutContext.Provider>
  );
};

/** `PrintoutProvider` where none is above: `EngineProvider` in a further window, or drawn alone. */
const OwnPrintouts = ({ children }: { children: ReactNode }): ReactElement =>
  useContext(PrintoutContext) === null ? (
    <PrintoutProvider>{children}</PrintoutProvider>
  ) : (
    <>{children}</>
  );

/** The screens' way to print and to save: `usePrintouts().print({ output, record })`. */
const usePrintouts = (): Printouts => {
  const value = useContext(PrintoutContext);
  if (value === null)
    throw new Error("usePrintouts needs PrintoutProvider above it.");
  return value;
};

/**
 * 8.24: how many documents were handed out and kept since the program opened. A screen that shows
 * whether its record's document was given reads again when it moves: a key of its `useLoad`.
 */
const useKeptPrintouts = (): number => {
  const value = useContext(KeptContext);
  if (value === null)
    throw new Error("useKeptPrintouts needs PrintoutProvider above it.");
  return value;
};

export type { Printouts };
export {
  OwnPrintouts,
  PRINTOUT_TEXTS,
  PrintoutProvider,
  useKeptPrintouts,
  usePrintouts,
};
