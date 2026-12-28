import { basename, extname, join } from "node:path";

import type { OutputName } from "@handijitcom/app-kit";
import { wireRows } from "@handijitcom/data";
import type { ReadResult } from "@handijitcom/data";
import type { Handlers } from "@handijitcom/electron/main";

import type { PROGRAM_CONTRACT } from "./program-contract";
import type { ProgramGuard } from "./program-guard";
import { readTextFile } from "./read-text-file";
import { refusalOf } from "./refusal-of";
import { offeredFileName } from "./safe-file-name";

/** The channels these handlers answer. */
type OutputChannel =
  | "outputs:render"
  | "outputs:excel"
  | "outputs:save-file"
  | "transfer:export-excel"
  | "transfer:read-sheet"
  | "transfer:read-text";

/** An output of a record, as the page asks for it. */
type OutputItem = {
  readonly output: string;
  readonly record: string;
  readonly layout?: string | undefined;
  readonly params?: Readonly<Record<string, unknown>> | undefined;
};

/** What an engine adds to the outputs its data process renders. */
type ProgramOutputs = {
  /** An output's name for people ("Fatura"), when its document names none itself. */
  readonly titleOf?: (output: string) => string | undefined;
  /**
   * What main adds to an item before it is rendered: a record's photos, read where the files
   * are (`params.images`). Default: the item as it is.
   */
  readonly prepare?: (item: OutputItem) => Promise<OutputItem>;
};

/** The part of Electron's `dialog` the outputs use. */
type OutputDialog<Window> = {
  readonly showOpenDialog: (
    window: Window,
    options: {
      title: string;
      filters: { name: string; extensions: string[] }[];
      properties: "openFile"[];
    }
  ) => Promise<{ canceled: boolean; filePaths: string[] }>;
  readonly showSaveDialog: (
    window: Window,
    options: {
      title: string;
      defaultPath: string;
      filters: { name: string; extensions: string[] }[];
    }
  ) => Promise<{ canceled: boolean; filePath?: string }>;
};

type OutputHandlersOptions<Window> = {
  readonly data: { readonly request: <T>(request: never) => Promise<T> };
  readonly dialog: OutputDialog<Window>;
  /** The program's window, the dialogs' parent. */
  readonly window: () => Window;
  /** The user's Documents folder, where a save dialog opens. */
  readonly documentsFolder: () => string;
  readonly writeFile: (path: string, bytes: Uint8Array) => Promise<void>;
  /** The company's day (`YYYY-MM-DD`), for the export's file name. */
  readonly today: () => string;
  /** The data process's channels a page may call. */
  readonly channels: ReadonlySet<string>;
  readonly guard: ProgramGuard;
  readonly outputs?: ProgramOutputs;
};

/** A printable document as the data process renders it (`outputs.render`, `outputs.merge`). */
type Printed = {
  readonly html: string;
  readonly title?: string;
  /** What its PDF is called (8.32); without it the title names the file. */
  readonly fileName?: string | OutputName;
  readonly paper: string;
  readonly widthMm: number;
  readonly heightMm: number;
};

/** A file an operation makes: its name and its content, one of three. */
type MadeFile = {
  /** Its parts are written with `xml` for an XML and `txt` for a text; another file names itself. */
  readonly fileName: string | OutputName;
  readonly xml?: string;
  readonly text?: string;
  readonly bytes?: Uint8Array;
};

type Answer<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message?: string };

type Saved = { fileName: string | null; error: string | null };

/** The most rows of a spreadsheet an import's dry run reads. */
const MAX_IMPORT_ROWS = 50_000;

const OUTPUT_ERRORS = Object.freeze({
  render: "Belge hazırlanamadı. Yeniden deneyin.",
  file: "Dosya hazırlanamadı. Yeniden deneyin.",
  write:
    "Dosya kaydedilemedi. Aynı adlı dosya açıksa kapatın, klasöre yazılabildiğini ve diskte yer olduğunu kontrol edip yeniden deneyin.",
  unknown: "Bu işlem bu programda yok.",
});

const CANCELLED: Saved = Object.freeze({ fileName: null, error: null });
const refused = (error: string): Saved => ({ fileName: null, error });

/** A file's bytes: the operation's own, else its text (an XML names itself). */
const bytesOf = (file: MadeFile): Uint8Array =>
  file.bytes ?? new TextEncoder().encode(file.xml ?? file.text ?? "");

/**
 * Main's output channels every program gets (7.2): a document the data process renders (one
 * record, or several merged into one) handed to the page as printable HTML (`DocumentPreview`
 * shows, prints and saves it as a PDF; a roll has no height of its own), an output's tables
 * written as Excel or CSV, the file an operation makes (an e-invoice's XML), the records' export
 * and the spreadsheet of an import's dry run, or a text file the page reads itself. Files are chosen in the system's dialogs; their
 * paths stay in main. A refusal of the data process, and a file that could not be written, come
 * back as their sentence (`error`); only a cancelled dialog answers nothing.
 */
const createOutputHandlers = <Window>({
  data,
  dialog,
  window,
  documentsFolder,
  writeFile,
  today,
  channels,
  guard,
  outputs = {},
}: OutputHandlersOptions<Window>): Pick<
  Handlers<typeof PROGRAM_CONTRACT>,
  OutputChannel
> => {
  /** The file the user picks; undefined for a closed dialog. */
  const pick = async (
    title: string,
    filter: { name: string; extensions: string[] }
  ): Promise<string | undefined> => {
    const chosen = await dialog.showOpenDialog(window(), {
      title,
      filters: [filter],
      properties: ["openFile"],
    });
    return chosen.canceled ? undefined : chosen.filePaths[0];
  };
  const op = async <T>(
    channel: string,
    input: unknown,
    fallback: string,
    /** The tables to build into a file there: main stays free however long the list is (8.21). */
    sheet?: { readonly format: "xlsx" | "csv"; readonly at: readonly string[] }
  ): Promise<{ readonly value: T } | { readonly error: string }> => {
    const request = {
      type: "op",
      channel,
      input,
      actorId: null,
      ...(sheet === undefined ? {} : { sheet }),
    };
    const answer = await data
      .request<Answer<T>>(request as never)
      .catch((error: unknown): Answer<T> => {
        const refusal = refusalOf(error);
        if (refusal === null) throw error;
        return refusal;
      });
    return answer.ok
      ? { value: answer.value }
      : { error: answer.message ?? fallback };
  };
  const save = async (
    title: string,
    fileName: string | OutputName,
    filter: { name: string; extension: string },
    bytes: () => Uint8Array
  ): Promise<Saved> => {
    const chosen = await dialog.showSaveDialog(window(), {
      title,
      defaultPath: join(
        documentsFolder(),
        offeredFileName(fileName, filter.extension)
      ),
      filters: [{ name: filter.name, extensions: [filter.extension] }],
    });
    if (chosen.canceled || chosen.filePath === undefined) return CANCELLED;
    try {
      await writeFile(chosen.filePath, bytes());
    } catch {
      return refused(OUTPUT_ERRORS.write);
    }
    return { fileName: basename(chosen.filePath), error: null };
  };
  const prepare = (item: OutputItem): Promise<OutputItem> =>
    outputs.prepare?.(item) ?? Promise.resolve(item);
  return {
    "outputs:render": async ({ items }) => {
      const [first] = items as [OutputItem];
      const ready = await Promise.all(items.map(prepare));
      const printed = await op<Printed>(
        ready.length === 1 ? "outputs.render" : "outputs.merge",
        ready.length === 1 ? ready[0] : { items: ready },
        OUTPUT_ERRORS.render
      );
      if ("error" in printed) return { document: null, error: printed.error };
      const { html, title, fileName, paper, widthMm, heightMm } = printed.value;
      return {
        document: {
          html,
          title: title ?? outputs.titleOf?.(first.output) ?? "Belge",
          ...(fileName === undefined
            ? {}
            : { fileName: offeredFileName(fileName, "pdf") }),
          widthMm,
          ...(paper.startsWith("receipt") ? {} : { heightMm }),
        },
        error: null,
      };
    },
    "outputs:excel": async (item) => {
      // A report may be asked for as CSV (`params.format`); every other output is Excel.
      const isCsv = item.params?.["format"] === "csv";
      const format = isCsv ? "csv" : "xlsx";
      const file = await op<{
        fileName: string | OutputName;
        tables: Uint8Array;
      }>("outputs.excel", item, OUTPUT_ERRORS.file, {
        format,
        at: ["value", "tables"],
      });
      if ("error" in file) return refused(file.error);
      return save(
        isCsv ? "CSV dosyasını kaydedin" : "Excel dosyasını kaydedin",
        file.value.fileName,
        { name: isCsv ? "CSV" : "Excel", extension: format },
        () => file.value.tables
      );
    },
    "outputs:save-file": async ({ channel, input, title }) => {
      if (!channels.has(channel)) return refused(OUTPUT_ERRORS.unknown);
      const blocked = guard.check(channel);
      if (blocked !== null) return refused(blocked.message);
      const file = await op<MadeFile>(channel, input, OUTPUT_ERRORS.file);
      if ("error" in file) return refused(file.error);
      const { fileName } = file.value;
      const extension =
        (typeof fileName === "string"
          ? extname(fileName).slice(1).toLowerCase()
          : "") || (file.value.xml === undefined ? "txt" : "xml");
      return save(
        title ?? "Dosyayı kaydedin",
        fileName,
        { name: extension.toUpperCase(), extension },
        () => bytesOf(file.value)
      );
    },
    "transfer:export-excel": async ({ kinds }) => {
      const file = await op<Uint8Array>(
        "transfer.export.tables",
        kinds === undefined ? {} : { kinds },
        OUTPUT_ERRORS.file,
        { format: "xlsx", at: ["value"] }
      );
      if ("error" in file) return refused(file.error);
      return save(
        "Excel dosyasını kaydedin",
        { document: "Aktarım", detail: today() },
        { name: "Excel", extension: "xlsx" },
        () => file.value
      );
    },
    "transfer:read-sheet": async (options) => {
      const path = await pick("İçe aktarılacak dosyayı seçin", {
        name: "Excel ya da CSV",
        extensions: ["xlsx", "xls", "csv", "txt"],
      });
      if (path === undefined) return { ...CANCELLED, sheets: [] };
      const request = { type: "read-sheet", path, maxRows: MAX_IMPORT_ROWS };
      const read = await data.request<ReadResult>(request as never);
      return {
        fileName: basename(path),
        sheets: read.ok
          ? read.sheets.map((sheet) => ({
              name: sheet.name,
              rows: wireRows(sheet.rows, {
                withTime: options?.withTime === true,
              }),
            }))
          : [],
        error: read.ok ? null : read.message,
      };
    },
    "transfer:read-text": async ({ extensions, title = "Dosyayı seçin" }) => {
      const path = await pick(title, {
        name: extensions.map((name) => name.toUpperCase()).join(", "),
        extensions,
      });
      if (path === undefined) return { ...CANCELLED, text: null };
      return {
        fileName: basename(path),
        ...(await readTextFile(path, extensions)),
      };
    },
  };
};

export type {
  OutputChannel,
  OutputDialog,
  OutputHandlersOptions,
  OutputItem,
  ProgramOutputs,
};
export { createOutputHandlers, MAX_IMPORT_ROWS, OUTPUT_ERRORS };
