import type { ProgramClient } from "@handijitcom/app-kit";

import { useMemo } from "react";

import { useProgramClient } from "./program-context";

/** What a document preview does through main: show it, print it, save it as a PDF (`DocumentPreview`). */
type DocumentActions = {
  readonly onPrint: ProgramClient["documents"]["print"];
  readonly onSavePdf: ProgramClient["documents"]["savePdf"];
  /** The preview's one-time address from main (2.4), the document under its own policy. */
  readonly loadPreview: ProgramClient["documents"]["preview"];
};

/**
 * Yazdır and PDF kaydet over the program's built-in channels (`document:print`,
 * `document:save-pdf`), to spread into `DocumentPreview`: `<DocumentPreview {...useDocumentActions()} … />`.
 * Needs `ProgramFrame` above it.
 */
const useDocumentActions = (): DocumentActions => {
  const client = useProgramClient();
  // Stable across renders: the preview asks main for an address when the document changes only.
  return useMemo(
    () => ({
      onPrint: (document) => client.documents.print(document),
      onSavePdf: (document) => client.documents.savePdf(document),
      loadPreview: (html) => client.documents.preview(html),
    }),
    [client]
  );
};

export type { DocumentActions };
export { useDocumentActions };
