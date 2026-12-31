import { fireEvent, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";

import { Fact, Facts } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "../react-screens/ui";

const valueOf = (label: string): HTMLElement =>
  screen.getByText(label).nextElementSibling as HTMLElement;
/** A value as it may break: "|" where a line may end inside a word. */
const breaksOf = (label: string): string =>
  valueOf(label).innerHTML.replaceAll("<wbr>", "|");

describe("Facts", () => {
  test("each name stands over its value; nothing reads –, or is left out", async () => {
    renderUi(
      <main>
        <Facts testId="facts">
          <Fact label="Tür">Firma</Fact>
          <Fact label="Açık fırsat">{0}</Fact>
          <Fact label="Sektör">{null}</Fact>
          <Fact label="Etiketler">{""}</Fact>
          <Fact label="Vergi dairesi" />
          <Fact label="Not" isOptional>
            {""}
          </Fact>
          <Fact label="Adres" isWide isOptional testId="address">
            Gebze, Kocaeli
          </Fact>
        </Facts>
      </main>
    );
    expect(
      [...screen.getByTestId("facts").children].map((fact) =>
        [...fact.children].map(({ textContent }) => textContent)
      )
    ).toEqual([
      ["Tür", "Firma"],
      ["Açık fırsat", "0"],
      ["Sektör", "–"],
      ["Etiketler", "–"],
      ["Vergi dairesi", "–"],
      ["Adres", "Gebze, Kocaeli"],
    ]);
    expect(screen.getByTestId("address").className).toContain("--wide");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("an amount and its currency stay on one line", () => {
    renderUi(
      <Facts>
        <Fact label="Son ödeme">13.12.2026 · 12.500.000,00 TL</Fact>
        <Fact label="Araç">34 ABC 123</Fact>
      </Facts>
    );
    expect(valueOf("Son ödeme").textContent).toBe(
      "13.12.2026 · 12.500.000,00\u00a0TL"
    );
    expect(breaksOf("Son ödeme")).not.toContain("|");
    expect(valueOf("Araç").textContent).toBe("34 ABC 123");
  });

  test("a group that leaves out what is empty has only what is known, and nothing at all is no list", () => {
    const { container } = renderUi(
      <>
        <Facts isOptional>
          <Fact label="Tür">Firma</Fact>
          <Fact label="Sektör">{null}</Fact>
          <Fact label="Borç">{0}</Fact>
        </Facts>
        <Facts isOptional>
          <Fact label="Not">{""}</Fact>
        </Facts>
      </>
    );
    const [known, none] = container.querySelectorAll("dl");
    expect(known?.textContent).toBe("TürFirmaBorç0");
    expect(none?.childElementCount).toBe(0);
    const css = readFileSync("lib/react/styles.css", "utf8");
    expect(css).toMatch(/\.hd-facts:empty \{\s*display: none;/u);
  });

  test("four beside each other at the most, in close rows", () => {
    const [, rule = ""] =
      /\.hd-facts \{([^}]*)\}/u.exec(
        readFileSync("lib/react/styles.css", "utf8")
      ) ?? [];
    expect(rule.replace(/\s+/gu, " ")).toContain(
      "minmax(min(100%, max(10rem, (100% - 3 * var(--app-rhythm)) / 4)), 1fr)"
    );
    expect(rule).toContain("gap: var(--hd-space-3) var(--app-rhythm)");
  });

  test("a value that names a record opens it; without a value there is no link", () => {
    const open = vi.fn();
    renderUi(
      <Facts>
        <Fact label="Ürün" onOpen={open}>
          Dolap gövdesi
        </Fact>
        <Fact label="Sipariş" onOpen={open}>
          {null}
        </Fact>
      </Facts>
    );
    fireEvent.click(screen.getByRole("button", { name: "Dolap gövdesi" }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(valueOf("Sipariş").innerHTML).toBe("–");
  });

  // Guard: a customer's address read "bilgi27@example.co / m".
  test("a long word breaks where a reader would break it, and is copied whole", () => {
    renderUi(
      <Facts>
        <Fact label="E-posta">bilgi27@example.com</Fact>
        <Fact label="IBAN">TR330006100519786457841326</Fact>
        <Fact label="Belge">Sözleşme HKD-2026/000123_ek ve ekleri</Fact>
        <Fact label="Ciro">12.500.000,00 TL</Fact>
        <Fact label="Telefon">0555 000 20 26</Fact>
        <Fact label="Uzun">Afyonkarahisarlılaştıramadıklarımızdan</Fact>
        <Fact label="Durum">
          <strong>Açık</strong>
        </Fact>
      </Facts>
    );
    expect(breaksOf("E-posta")).toBe("bilgi27@|example|.com");
    expect(breaksOf("IBAN")).toBe("TR33|0006|1005|1978|6457|8413|26");
    expect(breaksOf("Belge")).toBe("Sözleşme HKD|-2026|/000123|_ek ve ekleri");
    expect(breaksOf("Ciro")).toBe("12.500.000,00&nbsp;TL");
    expect(breaksOf("Telefon")).toBe("0555 000 20 26");
    expect(breaksOf("Uzun")).toBe("Afyonkarahisarlılaştıramadıklarımızdan");
    expect(breaksOf("Durum")).toBe("<strong>Açık</strong>");
    expect(valueOf("E-posta").textContent).toBe("bilgi27@example.com");
  });

  test("as many stand beside each other as fit, a wide one alone on its line", () => {
    const css = readFileSync("lib/react/styles.css", "utf8");
    expect(css).toMatch(
      /\.hd-facts \{[^}]*repeat\(\s*auto-fill,\s*minmax\(min\(100%, max\(10rem,/u
    );
    expect(css).toMatch(/\.hd-facts__fact--wide \{\s*grid-column: 1 \/ -1;/u);
  });
});
