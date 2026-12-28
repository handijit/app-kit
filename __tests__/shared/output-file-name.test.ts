import { describe, expect, test } from "vitest";

import { outputFileName } from "../../lib/index";

describe("the name of an output's file", () => {
  test.each([
    [
      { of: "34 ABC 123", document: "İş emri", detail: "IE000038" },
      "pdf",
      "34-abc-123-is-emri-ie000038.pdf",
    ],
    [
      {
        of: "Merve Koç",
        document: "Hesap dökümü",
        detail: "2026-01-01-2026-12-28",
      },
      "xlsx",
      "merve-koc-hesap-dokumu-2026-01-01-2026-12-28.xlsx",
    ],
    [
      { document: "Stok durumu", detail: "2026-12-28" },
      "xlsx",
      "stok-durumu-2026-12-28.xlsx",
    ],
    [
      { of: "IŞIK & ÇÖĞÜŞ Ltd. Şti.", document: "Fatura", detail: null },
      "pdf",
      "isik-cogus-ltd-sti-fatura.pdf",
    ],
    [{ of: "  ", document: "Makbuz", detail: "" }, undefined, "makbuz"],
    [{ of: "../../etc", document: "Fiş" }, "txt", "etc-fis.txt"],
    [{ of: "Straße", document: "Şekil" }, "csv", "strasse-sekil.csv"],
    [{ of: null, document: "…" }, "pdf", "belge.pdf"],
    [{ document: "Con" }, "pdf", "con-belge.pdf"],
    [{ document: "LPT1" }, undefined, "lpt1-belge"],
  ])("%o as %s is %s", (name, extension, expected) => {
    expect(outputFileName(name, extension)).toBe(expected);
  });

  test("is at most 100 characters: whose it is is shortened, the number stays", () => {
    const long = outputFileName(
      { of: "Uzun Ünvanlı ".repeat(12), document: "İş emri", detail: "IE1" },
      "pdf"
    );
    expect(long.length).toBeLessThanOrEqual(100);
    expect(long).toMatch(/^uzun-unvanli-.*[^-]-is-emri-ie1\.pdf$/);
    const document = outputFileName(
      { of: "Ali", document: "Belge ".repeat(30), detail: "NO-7" },
      "pdf"
    );
    expect(document.length).toBeLessThanOrEqual(100);
    expect(document).toMatch(/^belge-.*-no-7\.pdf$/);
    const detail = outputFileName(
      { of: "Ali", document: "Fiş", detail: "9".repeat(300) },
      "pdf"
    );
    expect(detail).toBe(`${"9".repeat(96)}.pdf`);
  });
});
