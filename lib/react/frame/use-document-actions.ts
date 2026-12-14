import type { ProgramClient } from "@handijitcom/app-kit";

import { useProgramClient } from "./program-context";

/** What a document preview's buttons do: print it, save it as a PDF (`DocumentPreview`). */
type DocumentActions = {
  readonly onPrint: ProgramClient["documents"]["print"];
  readonly onSavePdf: ProgramClient["documents"]["savePdf"];
};

/**
 * Yazdır and PDF kaydet over the program's built-in channels (`document:print`,
 * `document:save-pdf`), to spread into `DocumentPreview`: `<DocumentPreview {...useDocumentActions()} … />`.
 * Needs `ProgramFrame` above it.
 */
const useDocumentActions = (): DocumentActions => {
  const client = useProgramClient();
  return {
    onPrint: (document) => client.documents.print(document),
    onSavePdf: (document) => client.documents.savePdf(document),
  };
};

export type { DocumentActions };
export { useDocumentActions };
