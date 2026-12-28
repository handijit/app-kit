import { mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, test, vi } from "vitest";

import {
  createOutputHandlers,
  MAX_IMPORT_ROWS,
  OUTPUT_ERRORS,
} from "../../lib/program/program-outputs";
import type { ProgramOutputs } from "../../lib/program/program-outputs";
import { PROGRAM_CONTRACT } from "../../lib/program/program-contract";
import {
  MAX_TEXT_FILE_MB,
  TEXT_FILE_ERRORS,
} from "../../lib/program/read-text-file";

const SHEET = {
  html: "<p>Fatura</p>",
  paper: "a4",
  widthMm: 210,
  heightMm: 297,
};
/** The file as the data process built it. */
const FILE = new Uint8Array([0x50, 0x4b]);

const setup = (
  answers: Record<string, unknown>,
  { outputs, blocked }: { outputs?: ProgramOutputs; blocked?: string } = {}
) => {
  const request = vi.fn(
    async (message: { channel?: string; type: string }): Promise<unknown> => {
      const answer = answers[message.channel ?? message.type];
      if (answer instanceof Error) throw answer;
      return answer;
    }
  );
  const dialog = {
    showSaveDialog: vi.fn(
      async (
        _window: string,
        options: { defaultPath: string }
      ): Promise<{ canceled: boolean; filePath?: string }> => ({
        canceled: false,
        filePath: options.defaultPath,
      })
    ),
    showOpenDialog: vi.fn(
      async (): Promise<{ canceled: boolean; filePaths: string[] }> => ({
        canceled: false,
        filePaths: ["/gelen/liste.xlsx"],
      })
    ),
  };
  const writeFile = vi.fn<(path: string, bytes: Uint8Array) => Promise<void>>(
    async () => undefined
  );
  const handlers = createOutputHandlers<string>({
    data: { request: request as never },
    dialog,
    window: () => "window",
    documentsFolder: () => "/Belgeler",
    writeFile,
    today: () => "2026-12-22",
    channels: new Set(["invoice.xml"]),
    guard: {
      check: () =>
        blocked === undefined
          ? null
          : { ok: false, code: "READ_ONLY", message: blocked, fields: [] },
    } as never,
    ...(outputs === undefined ? {} : { outputs }),
  });
  const run = (channel: keyof typeof handlers, input: unknown = {}) =>
    (handlers[channel] as (value: unknown) => unknown)(input);
  return { run, request, dialog, writeFile };
};

const refusal = (message?: string) => ({
  ok: false,
  ...(message === undefined ? {} : { message }),
});

const thrown = (message: string, code?: string) =>
  Object.assign(new Error(message), code === undefined ? {} : { code });

describe("outputs:render", () => {
  test("should render one record at its sheet's size, named by itself", async () => {
    const { run, request } = setup({
      "outputs.render": { ok: true, value: { ...SHEET, title: "Etiket" } },
    });
    const item = { output: "invoice", record: "r1", layout: "a5" };
    expect(await run("outputs:render", { items: [item] })).toEqual({
      document: {
        html: SHEET.html,
        title: "Etiket",
        widthMm: 210,
        heightMm: 297,
      },
      error: null,
    });
    expect(request).toHaveBeenCalledWith({
      type: "op",
      channel: "outputs.render",
      input: item,
      actorId: null,
    });
  });

  test("should hand the page the name of the PDF, whose it is and which one", async () => {
    const named = async (fileName: unknown) =>
      setup({
        "outputs.render": {
          ok: true,
          value: { ...SHEET, title: "İş emri IE000038", fileName },
        },
      }).run("outputs:render", { items: [{ output: "work", record: "r1" }] });
    expect(
      await named({
        of: "34 ABC 123",
        document: "İş emri",
        detail: "IE000038",
      })
    ).toMatchObject({
      document: {
        title: "İş emri IE000038",
        fileName: "34-abc-123-is-emri-ie000038.pdf",
      },
    });
    expect(await named("a/b: 1")).toMatchObject({
      document: { fileName: "b 1.pdf" },
    });
  });

  test("should merge several, each prepared, a roll without a height", async () => {
    const { run, request } = setup(
      {
        "outputs.merge": {
          ok: true,
          value: { ...SHEET, paper: "receipt80", widthMm: 80 },
        },
      },
      {
        outputs: {
          titleOf: () => "Fiş",
          prepare: async (item) => ({ ...item, params: { images: [] } }),
        },
      }
    );
    const items = [
      { output: "receipt", record: "r1" },
      { output: "receipt", record: "r2" },
    ];
    expect(await run("outputs:render", { items })).toEqual({
      document: { html: SHEET.html, title: "Fiş", widthMm: 80 },
      error: null,
    });
    expect(request.mock.lastCall?.[0]).toMatchObject({
      input: {
        items: items.map((item) => ({ ...item, params: { images: [] } })),
      },
    });
  });

  test("should answer a refusal's sentence, its own when it has none, and pass a fault on", async () => {
    const items = [{ output: "invoice", record: "r1" }];
    const answer = async (value: unknown) =>
      setup({ "outputs.render": value }).run("outputs:render", { items });
    expect(await answer(refusal("Fatura yok."))).toEqual({
      document: null,
      error: "Fatura yok.",
    });
    expect(await answer(refusal())).toEqual({
      document: null,
      error: OUTPUT_ERRORS.render,
    });
    expect(await answer(thrown("Fatura silinmiş.", "NOT_FOUND"))).toEqual({
      document: null,
      error: "Fatura silinmiş.",
    });
    await expect(answer(thrown("boom"))).rejects.toThrow("boom");
    expect(await answer({ ok: true, value: SHEET })).toMatchObject({
      document: { title: "Belge" },
    });
  });
});

describe("outputs:excel", () => {
  const item = { output: "statement", record: "r1" };

  test("should write the tables as Excel, or as CSV when asked", async () => {
    const { run, dialog, request, writeFile } = setup({
      "outputs.excel": {
        ok: true,
        value: { fileName: "ekstre: 2026.xlsx", tables: FILE },
      },
    });
    expect(await run("outputs:excel", item)).toEqual({
      fileName: "ekstre 2026.xlsx",
      error: null,
    });
    expect(dialog.showSaveDialog).toHaveBeenLastCalledWith("window", {
      title: "Excel dosyasını kaydedin",
      defaultPath: "/Belgeler/ekstre 2026.xlsx",
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    expect(writeFile.mock.lastCall?.[1]).toBe(FILE);
    // Guard: main built the file and its window hung for seconds on a long list.
    expect(request.mock.lastCall?.[0]).toMatchObject({
      sheet: { format: "xlsx", at: ["value", "tables"] },
    });
    await run("outputs:excel", { ...item, params: { format: "csv" } });
    expect(dialog.showSaveDialog.mock.lastCall?.[1]).toMatchObject({
      title: "CSV dosyasını kaydedin",
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    expect(request.mock.lastCall?.[0]).toMatchObject({
      sheet: { format: "csv" },
    });
  });

  // Guard: a refusal without a sentence looked like a cancelled dialog.
  test("should never answer a refusal as a cancel", async () => {
    const { run, dialog } = setup({ "outputs.excel": refusal() });
    expect(await run("outputs:excel", item)).toEqual({
      fileName: null,
      error: OUTPUT_ERRORS.file,
    });
    expect(dialog.showSaveDialog).not.toHaveBeenCalled();
  });

  test.each([{ canceled: true }, { canceled: false }])(
    "should answer nothing for a closed dialog %j",
    async (chosen) => {
      const { run, dialog, writeFile } = setup({
        "outputs.excel": {
          ok: true,
          value: { fileName: "a.xlsx", tables: FILE },
        },
      });
      dialog.showSaveDialog.mockResolvedValueOnce(chosen);
      expect(await run("outputs:excel", item)).toEqual({
        fileName: null,
        error: null,
      });
      expect(writeFile).not.toHaveBeenCalled();
    }
  );

  // Guard: a file open in Excel failed as an unnamed fault.
  test("should say why the file was not written", async () => {
    const { run, writeFile } = setup({
      "outputs.excel": {
        ok: true,
        value: { fileName: "a.xlsx", tables: FILE },
      },
    });
    writeFile.mockRejectedValueOnce(new Error("EBUSY"));
    expect(await run("outputs:excel", item)).toEqual({
      fileName: null,
      error: OUTPUT_ERRORS.write,
    });
  });
});

describe("outputs:save-file", () => {
  const text = (bytes: Uint8Array | undefined) =>
    new TextDecoder().decode(bytes);

  test.each([
    [
      { fileName: "GIB2026.xml", xml: "<Invoice/>" },
      "GIB2026.xml",
      "XML",
      "<Invoice/>",
    ],
    [{ fileName: "GIB2026", xml: "<a/>" }, "GIB2026.xml", "XML", "<a/>"],
    [{ fileName: "liste", text: "satır" }, "liste.txt", "TXT", "satır"],
    [
      { fileName: { of: "Merve Koç", document: "Fatura" }, xml: "<a/>" },
      "merve-koc-fatura.xml",
      "XML",
      "<a/>",
    ],
    [{ fileName: { document: "Liste" }, text: "x" }, "liste.txt", "TXT", "x"],
    // A device's name does not open on Windows, whatever its extension.
    [{ fileName: "NUL.xml", xml: "<a/>" }, "NUL-belge.xml", "XML", "<a/>"],
    [{ fileName: "con", text: "x" }, "con-belge.txt", "TXT", "x"],
    [{ fileName: "a.PDF", bytes: new Uint8Array([0x25]) }, "a.PDF", "PDF", "%"],
    [{ fileName: "bos.txt" }, "bos.txt", "TXT", ""],
  ])(
    "should save the file %j where the user picks",
    async (file, name, type, content) => {
      const { run, dialog, writeFile } = setup({
        "invoice.xml": { ok: true, value: file },
      });
      expect(
        await run("outputs:save-file", {
          channel: "invoice.xml",
          input: { invoice: "f1" },
        })
      ).toEqual({ fileName: name, error: null });
      expect(dialog.showSaveDialog.mock.lastCall?.[1]).toMatchObject({
        title: "Dosyayı kaydedin",
        filters: [{ name: type }],
      });
      expect(text(writeFile.mock.lastCall?.[1])).toBe(content);
    }
  );

  test("should title the dialog as asked and answer the operation's refusal", async () => {
    const { run, dialog } = setup({
      "invoice.xml": { ok: true, value: { fileName: "a.xml", xml: "" } },
    });
    await run("outputs:save-file", {
      channel: "invoice.xml",
      title: "e-Fatura dosyasını kaydedin",
    });
    expect(dialog.showSaveDialog.mock.lastCall?.[1]).toMatchObject({
      title: "e-Fatura dosyasını kaydedin",
    });
    expect(
      await setup({ "invoice.xml": refusal("Vergi no eksik.") }).run(
        "outputs:save-file",
        { channel: "invoice.xml" }
      )
    ).toEqual({ fileName: null, error: "Vergi no eksik." });
  });

  test("should reach no channel outside the program's, and no write past the guard", async () => {
    const outside = setup({});
    expect(
      await outside.run("outputs:save-file", { channel: "secret" })
    ).toEqual({ fileName: null, error: OUTPUT_ERRORS.unknown });
    const locked = setup({}, { blocked: "Lisans geçerli değil." });
    expect(
      await locked.run("outputs:save-file", { channel: "invoice.xml" })
    ).toEqual({ fileName: null, error: "Lisans geçerli değil." });
    expect(outside.request).not.toHaveBeenCalled();
    expect(locked.request).not.toHaveBeenCalled();
  });
});

describe("transfer", () => {
  test("should export every kind or those named, under the day's name", async () => {
    const { run, request } = setup({
      "transfer.export.tables": { ok: true, value: FILE },
    });
    expect(await run("transfer:export-excel")).toEqual({
      fileName: "aktarim-2026-12-22.xlsx",
      error: null,
    });
    expect(request.mock.lastCall?.[0]).toMatchObject({ input: {} });
    await run("transfer:export-excel", { kinds: ["party"] });
    expect(request.mock.lastCall?.[0]).toMatchObject({
      input: { kinds: ["party"] },
    });
    expect(
      await setup({ "transfer.export.tables": refusal() }).run(
        "transfer:export-excel"
      )
    ).toEqual({ fileName: null, error: OUTPUT_ERRORS.file });
  });

  test("should read the picked spreadsheet's sheets", async () => {
    const { run, request } = setup({
      "read-sheet": {
        ok: true,
        sheets: [{ name: "Sayfa1", rows: [["Ad", 5, true, null]] }],
      },
    });
    expect(await run("transfer:read-sheet")).toEqual({
      fileName: "liste.xlsx",
      sheets: [{ name: "Sayfa1", rows: [["Ad", 5, true, null]] }],
      error: null,
    });
    expect(request).toHaveBeenCalledWith({
      type: "read-sheet",
      path: "/gelen/liste.xlsx",
      maxRows: MAX_IMPORT_ROWS,
    });
  });

  test("should keep a date's time only where it is asked for", async () => {
    const at = (text: string): Date => new Date(`${text}Z`);
    const { run } = setup({
      "read-sheet": {
        ok: true,
        sheets: [
          {
            name: "HGS",
            rows: [
              ["Geçiş", "Vade"],
              [at("2026-12-22T14:30:15"), at("2026-12-30T00:00:00")],
              [at("2026-12-23T00:00:00"), at("2026-12-31T00:00:00")],
            ],
          },
        ],
      },
    });
    const rowsOf = async (options?: { withTime?: boolean }) =>
      (
        (await run("transfer:read-sheet", options)) as {
          sheets: { rows: unknown[][] }[];
        }
      ).sheets[0]?.rows.slice(1);
    const days = [
      ["2026-12-22", "2026-12-30"],
      ["2026-12-23", "2026-12-31"],
    ];
    expect(await rowsOf()).toEqual(days);
    expect(await rowsOf({})).toEqual(days);
    expect(await rowsOf({ withTime: false })).toEqual(days);
    expect(await rowsOf({ withTime: true })).toEqual([
      ["2026-12-22T14:30:15", "2026-12-30"],
      ["2026-12-23T00:00:00", "2026-12-31"],
    ]);
  });

  test("should answer an unreadable file's sentence and nothing for a closed dialog", async () => {
    const broken = setup({
      "read-sheet": { ok: false, message: "Dosya parolalı." },
    });
    expect(await broken.run("transfer:read-sheet")).toEqual({
      fileName: "liste.xlsx",
      sheets: [],
      error: "Dosya parolalı.",
    });
    broken.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: true,
      filePaths: [],
    });
    expect(await broken.run("transfer:read-sheet")).toEqual({
      fileName: null,
      sheets: [],
      error: null,
    });
  });
});

describe("transfer:read-text", () => {
  const folder = mkdtempSync(join(tmpdir(), "app-kit-metin-"));
  afterAll(() => rmSync(folder, { recursive: true }));
  const CALENDAR = "BEGIN:VCALENDAR\r\nSUMMARY:Şule Öğüt\r\nEND:VCALENDAR\r\n";
  const made = (name: string, content: string | Uint8Array): string => {
    const path = join(folder, name);
    writeFileSync(path, content);
    return path;
  };
  const pick = async (
    path: string | null,
    input: object = { extensions: ["ics"] }
  ) => {
    const { run, dialog } = setup({});
    dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: path === null,
      filePaths: path === null ? [] : [path],
    });
    return { answer: await run("transfer:read-text", input), dialog };
  };

  test("should read the picked file as it is, and tell the page its name alone", async () => {
    const { answer, dialog } = await pick(made("oda.ics", CALENDAR));
    expect(answer).toEqual({
      fileName: "oda.ics",
      text: CALENDAR,
      error: null,
    });
    expect(dialog.showOpenDialog).toHaveBeenCalledWith("window", {
      title: "Dosyayı seçin",
      filters: [{ name: "ICS", extensions: ["ics"] }],
      properties: ["openFile"],
    });
    const titled = await pick(made("bos.txt", ""), {
      extensions: ["ics", "txt"],
      title: "Takvim dosyasını seçin",
    });
    expect(titled.answer).toEqual({
      fileName: "bos.txt",
      text: "",
      error: null,
    });
    expect(titled.dialog.showOpenDialog.mock.lastCall).toMatchObject([
      "window",
      {
        title: "Takvim dosyasını seçin",
        filters: [{ name: "ICS, TXT", extensions: ["ics", "txt"] }],
      },
    ]);
  });

  test("should answer nothing for a closed dialog", async () => {
    expect((await pick(null)).answer).toEqual({
      fileName: null,
      text: null,
      error: null,
    });
  });

  test("should leave the byte order mark out and take a name in capitals", async () => {
    const { answer } = await pick(made("ODA2.ICS", `\uFEFF${CALENDAR}`));
    expect(answer).toMatchObject({ fileName: "ODA2.ICS", text: CALENDAR });
  });

  test("should refuse a file over the limit, and read one at it", async () => {
    const path = made("buyuk.ics", "");
    truncateSync(path, MAX_TEXT_FILE_MB * 1024 * 1024 + 1);
    expect((await pick(path)).answer).toEqual({
      fileName: "buyuk.ics",
      text: null,
      error: TEXT_FILE_ERRORS.tooLarge,
    });
    truncateSync(path, MAX_TEXT_FILE_MB * 1024 * 1024);
    expect((await pick(path)).answer).toMatchObject({ error: null });
  });

  test("should read no extension but those asked for", async () => {
    const path = made("gizli.txt", "gizli");
    expect((await pick(path)).answer).toEqual({
      fileName: "gizli.txt",
      text: null,
      error: "Bu dosya türü burada okunamaz. .ics uzantılı bir dosya seçin.",
    });
    expect((await pick(made("ics", "gizli"))).answer).toMatchObject({
      text: null,
    });
  });

  test("should say so when the text is not UTF-8 or the file is gone", async () => {
    const latin = made("eski.ics", new Uint8Array([0x53, 0xfe, 0x6c]));
    expect((await pick(latin)).answer).toMatchObject({
      text: null,
      error: TEXT_FILE_ERRORS.encoding,
    });
    expect((await pick(join(folder, "yok.ics"))).answer).toMatchObject({
      text: null,
      error: TEXT_FILE_ERRORS.unreadable,
    });
  });

  test.each([[[]], [["*"]], [["../ics"]], [[".ics"]]])(
    "should take no extensions like %j",
    (extensions) => {
      const { input } = PROGRAM_CONTRACT.invoke["transfer:read-text"];
      expect(input.safeParse({ extensions }).success).toBe(false);
      expect(input.safeParse({ extensions: ["ics"] }).success).toBe(true);
    }
  );
});
