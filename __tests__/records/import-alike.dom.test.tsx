import { ToastHub } from "@handijitcom/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { NavigationProvider } from "../../lib/react";
import { ImportWizard, recordTerms } from "../../lib/records";
import type { RecordImportReport } from "@handijitcom/engine-kit";
import { violationsInBothThemes } from "../support/dom";
import { createFiles, createProducts, PRODUCT } from "./support/products";
import { clearToasts, flush, T, term } from "./support/screen";
import { Ui } from "./support/ui";

afterEach(clearToasts);

const W = T.importing;
const terms = recordTerms(PRODUCT, term);

type Row = RecordImportReport["rows"][number];
const row = (at: number, more: Partial<Row> = {}): Row => ({
  row: at,
  action: "create",
  id: null,
  issues: [],
  warnings: [],
  ...more,
});
const report = (
  counts: Partial<RecordImportReport>,
  rows: readonly Row[] = []
): RecordImportReport => ({
  createCount: 0,
  updateCount: 0,
  errorCount: 0,
  warningCount: 0,
  ...counts,
  rows,
});

/** What a second import of the same file finds, one row of each kind. */
const ALIKE = [
  row(2, {
    candidates: [
      { id: "p1", fields: ["phone"], title: "Çay" },
      { id: "p2", fields: ["phone", "name"], title: "Ayran" },
    ],
    isLikelySame: true,
  }),
  row(3, {
    candidates: [
      { id: "p1", fields: ["phone"] },
      { id: "p2", fields: ["phone"] },
    ],
    isLikelySame: true,
  }),
  row(4, { repeats: { row: 2, fields: ["phone", "unknown"] } }),
  row(5, { action: "update", id: "p3" }),
  row(6, { action: "update", id: "p3", isUnchanged: true }),
  row(7),
];

const press = async (name: string): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name }));
  await flush();
};

/** The wizard on its preview, over these answers of the dry run. */
const openPreview = (...answers: readonly RecordImportReport[]) =>
  openPreviewOf(PRODUCT, ...answers);
const openPreviewOf = async (
  definition: typeof PRODUCT,
  ...answers: readonly RecordImportReport[]
) => {
  const { client, calls } = createProducts();
  for (const answer of answers)
    calls.importPreview.mockResolvedValueOnce(answer);
  const { pickImport } = createFiles();
  pickImport.mockResolvedValue({
    fileName: "urunler.xlsx",
    headers: ["Ürün adı", "Telefon"],
    rows: [
      ["Ayran", "0532"],
      [null, "0533"],
      ["Gazoz", "0532"],
      ["Simit", null],
      [null, null],
      ["Su", null],
    ],
  });
  render(
    <Ui>
      <NavigationProvider initial={{ view: "import" }}>
        <main>
          <ImportWizard
            definition={definition}
            terms={terms}
            client={client}
            pickImport={pickImport}
            onDone={vi.fn()}
            onCancel={vi.fn()}
          />
        </main>
        <ToastHub regionLabel="Bildirimler" closeLabel="Kapat" />
      </NavigationProvider>
    </Ui>
  );
  await press(W.pick);
  await press("İleri");
  await press("İleri");
  return calls;
};
const lines = (): string[] =>
  within(screen.getByRole("grid", { name: W.alike }))
    .getAllByRole("row")
    .slice(1)
    .map((line) => line.textContent);
const mark = (index: number): void => {
  fireEvent.click(
    within(screen.getByRole("grid", { name: W.alike })).getAllByRole(
      "checkbox"
    )[index] as HTMLElement
  );
};

describe("ImportWizard: rows the program already has", () => {
  test("should show them counted, leave them out, and say what each is like", async () => {
    const calls = await openPreview(
      report({ createCount: 4, updateCount: 2 }, ALIKE),
      report({ createCount: 2, updateCount: 2, skipCount: 2 })
    );
    expect(calls.importPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        choices: [
          { row: 2, action: "skip" },
          { row: 3, action: "skip" },
        ],
      })
    );
    expect(screen.getByText(W.summary("2", "2", "2"))).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "2 satır zaten var · 1 satır dosyada tekrar ediyor · 2 satır var olan kaydı günceller",
      })
    ).toBeTruthy();
    const shown = lines();
    expect(shown[0]).toContain("Ayran");
    // The record it shares the most with, not the first one found.
    expect(shown[0]).toContain(
      "Ayran · aynı: Telefon, Ürün adı ve 1 kayıt daha"
    );
    expect(shown[0]).toContain("Atlanacak");
    // A row without a title is called by its first filled cell.
    expect(shown[1]).toContain("0533");
    expect(shown[1]).toContain("Programdaki bir kayıt · aynı: Telefon");
    expect(shown[1]).toContain("ve 1 kayıt daha");
    expect(shown[2]).toContain("Dosyanın 2. satırı · aynı: Telefon, unknown");
    expect(shown[2]).toContain("Eklenecek");
    expect(shown[3]).toContain("Programdaki kaydı günceller");
    expect(shown[4]).toContain("Aynısı programda var, değişiklik yok");
    expect(shown).toHaveLength(5);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should name the one record a row is like, and no others", async () => {
    await openPreview(
      report({ createCount: 1 }, [
        row(2, {
          candidates: [{ id: "p1", fields: ["phone"], title: "Çay" }],
          isLikelySame: true,
        }),
      ]),
      report({ skipCount: 1 })
    );
    expect(lines()[0]).toContain("Çay · aynı: Telefon");
    expect(lines()[0]).not.toContain("kayıt daha");
  });

  test("should add, update and leave out the marked rows, and write them so", async () => {
    const calls = await openPreview(
      report({ createCount: 4, updateCount: 2 }, ALIKE),
      report({ skipCount: 2 }),
      report({ skipCount: 1 }),
      report({ skipCount: 0 }),
      report({ skipCount: 0 }),
      report({ skipCount: 1 })
    );
    const give = (name: string) =>
      screen.getByRole<HTMLButtonElement>("button", { name });
    expect(give(W.give.skip).disabled).toBe(true);
    // The most alike of its two records is the one "Güncelle" writes on.
    mark(1);
    await press(W.give.update);
    expect(calls.importPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        choices: [
          { row: 2, action: "update", id: "p2" },
          { row: 3, action: "skip" },
        ],
      })
    );
    expect(lines()[0]).toContain("Güncellenecek");
    // As like one record as the other: it can be added, not updated.
    mark(2);
    expect(give(W.give.update).disabled).toBe(true);
    await press(W.give.new);
    expect(lines()[1]).toContain("Eklenecek");
    // Every row at once; one a key found is not added a second time.
    mark(0);
    expect(screen.getByText(W.marked("5"))).toBeTruthy();
    await press(W.give.new);
    expect(lines().map((line) => line.includes("Eklenecek"))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    mark(4);
    await press(W.give.skip);
    calls.importCommit.mockResolvedValueOnce({
      ok: true,
      batchId: 7,
      report: report({ createCount: 4, updateCount: 1, skipCount: 1 }),
    });
    await press(W.commit);
    expect(calls.importCommit).toHaveBeenCalledWith(
      expect.objectContaining({ choices: [{ row: 5, action: "skip" }] })
    );
    expect(screen.getByText(W.done("4", "1", "1"))).toBeTruthy();
  });

  test("should call a row by its first cell where the file cannot give the title", async () => {
    await openPreviewOf(
      { ...PRODUCT, title: "created_by" } as unknown as typeof PRODUCT,
      report({ createCount: 1 }, [ALIKE[2] as Row])
    );
    expect(lines()[0]).toContain("Gazoz");
  });

  test("should stay on the columns with main's sentence when it refuses the dry run", async () => {
    await openPreview({
      ok: false,
      code: "INVALID",
      message: "Bu dosya şimdi okunamıyor.",
      fields: [],
      details: {},
    } as never);
    expect(screen.getByText(/Bu dosya şimdi okunamıyor\./)).toBeTruthy();
    expect(screen.getByText(W.mappingDescription)).toBeTruthy();
  });

  test("should keep the choices as they were when the counts cannot be read", async () => {
    const calls = await openPreview(
      report({ createCount: 1 }, [ALIKE[2] as Row])
    );
    calls.importPreview.mockRejectedValueOnce(new Error("Dosya okunamadı."));
    mark(1);
    await press(W.give.skip);
    expect(screen.getByText(`${W.failed}: Dosya okunamadı.`)).toBeTruthy();
    expect(lines()[0]).toContain("Eklenecek");
  });

  // Guard: "Aktar" pressed while the counts were on their way wrote the rows as they were before.
  test("should write nothing until the counts of the last choice are there", async () => {
    let arrive: (counts: RecordImportReport) => void = () => undefined;
    const calls = await openPreview(
      report({ createCount: 4, updateCount: 2 }, ALIKE),
      report({ skipCount: 2 })
    );
    calls.importPreview.mockReturnValueOnce(
      new Promise<RecordImportReport>((resolve) => {
        arrive = resolve;
      })
    );
    mark(1);
    fireEvent.click(screen.getByRole("button", { name: W.give.update }));
    const commit = screen.getByRole("button", { name: W.commit });
    expect(commit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(commit);
    fireEvent.keyDown(commit, { key: "Enter", ctrlKey: true });
    await flush();
    expect(calls.importCommit).not.toHaveBeenCalled();
    arrive(report({ updateCount: 3, skipCount: 1 }));
    await flush();
    await press(W.commit);
    expect(calls.importCommit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        choices: expect.arrayContaining([
          expect.objectContaining({ row: 2, action: "update" }),
        ]) as unknown,
      })
    );
  });

  // Guard: İleri went on with the last file while the next one was still being read.
  test("should wait for the file that is being read, and read one at a time", async () => {
    const { client } = createProducts();
    const files: ((file: null) => void)[] = [];
    const pickImport = vi.fn(
      () => new Promise<null>((resolve) => files.push(resolve))
    );
    render(
      <Ui>
        <ImportWizard
          definition={PRODUCT}
          terms={terms}
          client={client}
          pickImport={pickImport}
          onDone={vi.fn()}
          onCancel={vi.fn()}
        />
      </Ui>
    );
    const next = screen.getByRole("button", { name: "İleri" });
    await press(W.pick);
    await press(W.pick);
    expect(pickImport).toHaveBeenCalledTimes(1);
    expect(next.getAttribute("aria-disabled")).toBe("true");
    files[0]?.(null);
    await flush();
    expect(next.getAttribute("aria-disabled")).toBeNull();
    await press("İleri");
    expect(screen.getByText(W.noFile)).toBeTruthy();
  });
});
