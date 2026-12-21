import type {
  ProgramOutputItem,
  ProgramPrintable,
  ProgramSavedFile,
} from "@handijitcom/app-kit";
import { DocumentPreview } from "@handijitcom/app-kit/react";
import { toast } from "@handijitcom/ui";
import { createContext, useContext, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useDocumentActions } from "../use-document-actions";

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
});

const PrintoutContext = createContext<Printouts | null>(null);

/**
 * Yazdır, toplu yazdır and Excel over main's output channels (7.2), for every screen under it: the
 * documents wait in a queue and are shown one after the other in `DocumentPreview`. A refusal is
 * said in its own sentence. Needs `ProgramFrame` above it; `EngineProvider` brings it.
 */
const PrintoutProvider = ({
  texts,
  children,
}: {
  texts?: OwnTexts<typeof PRINTOUT_TEXTS>;
  children: ReactNode;
}): ReactElement => {
  const client = useProgramClient();
  const documentActions = useDocumentActions();
  const [queue, setQueue] = useState<readonly ProgramPrintable[]>([]);
  // Each document has its own preview: one's failure does not stand over the next.
  const [shown, setShown] = useState(0);
  const preview = queue[0] ?? null;
  const value = useMemo((): Printouts => {
    const words = withOwnTexts(PRINTOUT_TEXTS, texts);
    const show = (document: ProgramPrintable): void =>
      setQueue((current) => [...current, document]);
    const render = async (
      items: readonly ProgramOutputItem[]
    ): Promise<void> => {
      try {
        const { document, error } = await client.outputs.render(items);
        if (document === null) toast.error(error ?? words.renderFailed);
        else show(document);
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
      show,
      excel: (item) => save(() => client.outputs.excel(item)),
      saveFile: (request) => save(() => client.outputs.saveFile(request)),
    };
  }, [client, texts]);
  return (
    <PrintoutContext.Provider value={value}>
      {children}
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
          fileName={preview.title}
          {...documentActions}
          testId="document-preview"
        />
      )}
    </PrintoutContext.Provider>
  );
};

/** The screens' way to print and to save: `usePrintouts().print({ output, record })`. */
const usePrintouts = (): Printouts => {
  const value = useContext(PrintoutContext);
  if (value === null)
    throw new Error("usePrintouts needs PrintoutProvider above it.");
  return value;
};

export type { Printouts };
export { PRINTOUT_TEXTS, PrintoutProvider, usePrintouts };
