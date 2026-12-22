import type { ProgramDocument } from "@handijitcom/app-kit";
import { formatDate } from "@handijitcom/ui";

import type { EncryptionTexts } from "./encryption-context";

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The paper the recovery code is kept on: large, in groups, with what it is for. */
const recoveryPaper = (
  programName: string,
  recoveryCode: string,
  texts: EncryptionTexts,
  now: Date = new Date()
): ProgramDocument => ({
  // The code is never in a title: a print queue shows it.
  title: `${programName} ${texts.paperTitle}`,
  html: `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 0; }
body { margin: 0; padding: 25mm 20mm; color: #000; font: 12pt/1.5 system-ui, sans-serif; }
h1 { margin: 0 0 6mm; font-size: 22pt; }
p { margin: 0 0 6mm; }
.code { margin: 0 0 8mm; padding: 8mm 6mm; border: 0.5mm solid #000; font: 700 20pt/1.6 ui-monospace, Consolas, monospace; text-align: center; }
.code span { display: inline-block; margin: 0 2mm; }
</style></head><body><h1>${escape(texts.paperTitle)}</h1><p>${escape(texts.paperLead(programName))}</p><p class="code">${recoveryCode
    .split("-")
    .map((group) => `<span>${escape(group)}</span>`)
    .join(" ")}</p><p>${escape(texts.paperKeep)}</p><p>${escape(
    texts.paperDate
  )}: ${formatDate(now)}</p></body></html>`,
});

export { recoveryPaper };
