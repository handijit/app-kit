import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { Comparison, COMPARISON_KEYS } from "../../lib/react";
import type {
  ComparisonField,
  ComparisonProps,
  ComparisonSide,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const FIELDS: ComparisonField[] = [
  { key: "name", label: "Unvan" },
  { key: "phone", label: "Telefon" },
  { key: "limit", label: "Kredi limiti" },
  { key: "city", label: "Şehir" },
  { key: "logo", label: "Logo" },
  { key: "note", label: "Not" },
];

const SIDES: ComparisonSide[] = [
  {
    id: "mine",
    title: "Sizin değişikliğiniz",
    values: {
      name: "Yılmaz Ticaret",
      phone: "0212 555 00 00",
      limit: "10.000,00",
      city: "İstanbul",
      logo: <b>logo</b>,
    },
    raw: { limit: 1_000_000 },
  },
  {
    id: "saved",
    title: "Kayıttaki",
    subtitle: "Ayşe, 14:05",
    values: {
      name: "Yılmaz Ticaret",
      phone: "0212 555 11 11",
      limit: "10.000,00 TL",
      city: 34,
      logo: <b>logo</b>,
    },
    raw: { limit: 1_000_000 },
  },
];

const renderComparison = (
  props: Partial<ComparisonProps> = {}
): ReturnType<typeof renderPattern> =>
  renderPattern(
    <Comparison
      label="Cari kart"
      fields={FIELDS}
      sides={SIDES}
      testId="comparison"
      {...props}
    />
  );

const rowOf = (label: string): HTMLElement =>
  screen.getByRole("rowheader", { name: new RegExp(`^${label}`) })
    .parentElement as HTMLElement;
const shownFields = (): string[] =>
  [...document.querySelectorAll("tbody th")].map(
    (head) => head.firstChild?.textContent ?? ""
  );
const radio = (field: string, side: string): HTMLInputElement =>
  screen.getByRole("radio", {
    name: `${field}: ${side} sürümünü al`,
  }) as HTMLInputElement;
const focusOn = (element: HTMLElement): void => {
  act(() => {
    element.focus();
  });
};

describe("Comparison", () => {
  test("should show the versions side by side with the differing fields marked", async () => {
    renderComparison({
      media: [
        {
          id: "front",
          label: "Ön",
          items: [
            <span key="a">giriş</span>,
            <span key="b">teslim</span>,
            <span key="c">ek</span>,
          ],
        },
      ],
    });
    const table = screen.getByRole("table", { name: "Cari kart" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((head) => head.textContent)
    ).toEqual(["Alan", "Sizin değişikliğiniz", "KayıttakiAyşe, 14:05"]);
    expect(
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => [row.textContent, row.getAttribute("data-differs")])
    ).toEqual([
      ["UnvanYılmaz TicaretYılmaz Ticaret", null],
      ["Telefonfarklı0212 555 00 000212 555 11 11", "true"],
      // The raw values agree although the shown ones do not.
      ["Kredi limiti10.000,0010.000,00 TL", null],
      ["Şehirfarklıİstanbul34", "true"],
      ["Logologologo", null],
      ["Not", null],
    ]);
    expect(rowOf("Telefon").tabIndex).toBe(0);
    expect(rowOf("Unvan").getAttribute("tabindex")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    const pictures = screen.getByRole("region", { name: "Görseller" });
    expect(pictures.textContent).toBe(
      "ÖngirişSizin değişikliğinizteslimKayıttakiek"
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw the pictures alone when no field is compared", async () => {
    renderComparison({
      fields: [],
      media: [
        {
          id: "front",
          label: "Ön",
          items: [
            <span key="a">giriş</span>,
            <span key="b">teslim</span>,
            <span key="c">ek</span>,
          ],
        },
      ],
    });
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByRole("region", { name: "Cari kart" }).textContent).toBe(
      "ÖngirişSizin değişikliğinizteslimKayıttakiAyşe, 14:05ek"
    );
    // D has no differences to filter, so the key is left alone.
    expect(
      fireEvent.keyDown(screen.getByTestId("comparison"), { key: "d" })
    ).toBe(true);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should say it is empty with neither a field nor a picture", () => {
    renderComparison({ fields: [] });
    expect(screen.getByText("Kayıt yok").textContent).toBe("Kayıt yok");
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("should document its keys", () => {
    expect(COMPARISON_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["comparison.field", "ArrowDown"],
      ["comparison.choose", "ArrowRight"],
      ["comparison.differences", "D"],
      ["comparison.apply", "Mod+Enter"],
    ]);
  });

  test("should show only the differences with D or its switch", () => {
    renderComparison();
    const root = screen.getByTestId("comparison");
    fireEvent.keyDown(root, { key: "d" });
    expect(shownFields()).toEqual(["Telefon", "Şehir"]);
    fireEvent.keyDown(root, { key: "d" });
    expect(shownFields()).toHaveLength(6);
    const toggle = screen.getByRole("switch", { name: "Yalnız farklar (D)" });
    fireEvent.click(toggle);
    expect(shownFields()).toEqual(["Telefon", "Şehir"]);
    fireEvent.click(toggle);
    expect(shownFields()).toHaveLength(6);
  });

  test("should move between the differing fields with the arrows", () => {
    renderComparison();
    focusOn(rowOf("Telefon"));
    fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(rowOf("Şehir"));
    fireEvent.keyDown(rowOf("Şehir"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(rowOf("Şehir"));
    fireEvent.keyDown(rowOf("Şehir"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(rowOf("Telefon"));
    fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(rowOf("Telefon"));
    // Without onResolve there is nothing to choose.
    expect(fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowRight" })).toBe(
      true
    );
    expect(fireEvent.keyDown(rowOf("Telefon"), { key: "Enter" })).toBe(true);
  });

  test("should resolve a conflict field by field and apply with Ctrl+Enter", async () => {
    const onResolve = vi.fn();
    renderComparison({ onResolve });
    expect(radio("Telefon", "Sizin değişikliğiniz").checked).toBe(true);
    expect(radio("Şehir", "Sizin değişikliğiniz").checked).toBe(true);
    expect(
      rowOf("Telefon").querySelector("td")?.getAttribute("data-chosen")
    ).toBe("true");
    expect(await violationsInBothThemes()).toEqual([]);
    focusOn(rowOf("Telefon"));
    fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowRight" });
    expect(radio("Telefon", "Kayıttaki").checked).toBe(true);
    fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowRight" });
    expect(radio("Telefon", "Kayıttaki").checked).toBe(true);
    fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowLeft" });
    expect(radio("Telefon", "Sizin değişikliğiniz").checked).toBe(true);
    fireEvent.keyDown(rowOf("Telefon"), { key: "ArrowLeft" });
    expect(radio("Telefon", "Sizin değişikliğiniz").checked).toBe(true);
    fireEvent.click(radio("Şehir", "Kayıttaki"));
    fireEvent.keyDown(rowOf("Şehir"), { key: "Enter", ctrlKey: true });
    expect(onResolve).toHaveBeenLastCalledWith({
      phone: "mine",
      city: "saved",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tümünde Kayıttaki" }));
    fireEvent.click(screen.getByRole("button", { name: "Seçimi uygula" }));
    expect(onResolve).toHaveBeenLastCalledWith({
      phone: "saved",
      city: "saved",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Tümünde Sizin değişikliğiniz" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Seçimi uygula" }));
    expect(onResolve).toHaveBeenLastCalledWith({
      phone: "mine",
      city: "mine",
    });
  });

  test("should start every differing field on the side it is told", () => {
    const onResolve = vi.fn();
    renderComparison({ onResolve, defaultSide: "saved" });
    expect(radio("Telefon", "Kayıttaki").checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Seçimi uygula" }));
    expect(onResolve).toHaveBeenCalledWith({ phone: "saved", city: "saved" });
  });

  test("should leave Ctrl+Enter alone without onResolve", () => {
    renderComparison();
    expect(
      fireEvent.keyDown(screen.getByTestId("comparison"), {
        key: "Enter",
        ctrlKey: true,
      })
    ).toBe(true);
  });

  test("should draw its loading, failed and empty states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderComparison({ isLoading: true });
    expect(screen.queryByRole("table")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(
      <Comparison
        label="Cari kart"
        fields={FIELDS}
        sides={SIDES}
        error="Kayıt yeniden okunamadı"
        onRetry={onRetry}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Comparison label="Cari kart" fields={FIELDS} sides={[]} />);
    expect(screen.getByText("Kayıt yok").textContent).toBe("Kayıt yok");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
