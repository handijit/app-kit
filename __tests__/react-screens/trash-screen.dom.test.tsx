import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider, ReadOnlyProvider, TrashScreen } from "../../lib/react";
import type { TrashItem, TrashScreenProps } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const ITEMS: TrashItem[] = [
  {
    id: "c1",
    version: 3,
    kind: "Cari",
    label: "Ayşe Yılmaz",
    deletedAt: "2026-12-10T07:00:00.000Z",
  },
  {
    id: "u1",
    version: 1,
    kind: "Ürün",
    label: "Vida M6",
    deletedAt: "2026-12-11T08:15:00.000Z",
    deletedBy: "Mehmet",
  },
  {
    id: "c2",
    version: 2,
    kind: "Cari",
    label: "Beta Gıda",
    deletedAt: "2026-12-09T10:00:00.000Z",
  },
];

const trash = (props: Partial<TrashScreenProps> = {}): ReactElement => (
  <TrashScreen items={ITEMS} onRestore={() => Promise.resolve()} {...props} />
);

const grid = (): HTMLElement =>
  screen.getByRole("grid", { name: "Çöp kutusu" });

const rowLabels = (): string[] =>
  within(grid())
    .getAllByRole("row")
    .filter((row) => row.getAttribute("aria-rowindex") !== null)
    .map((row) => within(row).getAllByRole("gridcell")[1]?.textContent ?? "");

const restoreButton = (): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>("button", { name: /geri getir$/i });

const select = (index: number): void => {
  fireEvent.click(
    screen.getAllByRole("checkbox", { name: "Seç" })[index] as HTMLElement
  );
};

const restore = async (): Promise<void> => {
  await act(async () => {
    fireEvent.click(restoreButton());
    await Promise.resolve();
  });
};

describe("TrashScreen", () => {
  test("should list the deleted records newest first with who deleted them", () => {
    renderUi(trash());
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Çöp kutusu"
    );
    expect(
      within(grid())
        .getAllByRole("columnheader")
        .map((header) => header.textContent)
    ).toEqual(["", "Kayıt", "Tür", "Silinme", "Silen"]);
    expect(rowLabels()).toEqual(["Vida M6", "Ayşe Yılmaz", "Beta Gıda"]);
    const first = within(grid()).getAllByRole("row")[1] as HTMLElement;
    expect(
      within(first)
        .getAllByRole("gridcell")
        .map((cell) => cell.textContent)
    ).toEqual(["", "Vida M6", "Ürün", "11.12.2026 11:15", "Mehmet"]);
    const second = within(grid()).getAllByRole("row")[2] as HTMLElement;
    expect(within(second).getAllByRole("gridcell")[4]?.textContent).toBe("");
    expect(restoreButton().textContent).toBe("Geri getir");
    expect(restoreButton().disabled).toBe(true);
  });

  test("should leave out who deleted when no record knows", () => {
    renderUi(
      trash({
        items: ITEMS.filter((item) => item.deletedBy === undefined),
        title: "Silinenler",
      })
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Silinenler"
    );
    expect(
      within(grid())
        .getAllByRole("columnheader")
        .map((header) => header.textContent)
    ).toEqual(["", "Kayıt", "Tür", "Silinme"]);
    // A single kind needs no filter.
    expect(screen.queryByRole("combobox", { name: /^Tür/ })).toBeNull();
  });

  test("should filter by kind", () => {
    renderUi(trash());
    const kind = screen.getByRole("combobox", { name: /^Tür/ });
    fireEvent.click(kind);
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Tümü",
      "Cari",
      "Ürün",
    ]);
    fireEvent.click(options[1] as HTMLElement);
    expect(rowLabels()).toEqual(["Ayşe Yılmaz", "Beta Gıda"]);
    fireEvent.click(kind);
    fireEvent.click(screen.getByRole("option", { name: "Tümü" }));
    expect(rowLabels()).toHaveLength(3);
  });

  test("should restore the chosen records and say how many came back", async () => {
    const onRestore = vi.fn(() => Promise.resolve());
    renderUi(trash({ onRestore }));
    select(0);
    select(2);
    expect(restoreButton().textContent).toBe("2 kaydı geri getir");
    await restore();
    expect(onRestore).toHaveBeenCalledWith([ITEMS[1], ITEMS[2]]);
    expect(screen.getByRole("status").textContent).toBe(
      "2 kayıt geri getirildi"
    );
    expect(restoreButton().textContent).toBe("Geri getir");
    expect(
      screen
        .getAllByRole<HTMLInputElement>("checkbox", { name: "Seç" })
        .some((box) => box.checked)
    ).toBe(false);
  });

  test("should restore only the chosen records the filter shows", async () => {
    const onRestore = vi.fn(() => Promise.resolve());
    renderUi(trash({ onRestore }));
    select(0);
    select(1);
    fireEvent.click(screen.getByRole("combobox", { name: /^Tür/ }));
    fireEvent.click(screen.getByRole("option", { name: "Cari" }));
    expect(restoreButton().textContent).toBe("1 kaydı geri getir");
    await restore();
    expect(onRestore).toHaveBeenCalledWith([ITEMS[0]]);
  });

  test("should grey the button while restoring and say why a restore failed", async () => {
    let refuse: (cause: Error) => void = () => undefined;
    const onRestore = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          refuse = reject;
        })
    );
    renderUi(trash({ onRestore }));
    select(1);
    await restore();
    expect(restoreButton().disabled).toBe(true);
    await act(async () => {
      refuse(
        new Error(
          "[HANDLER_FAILED] trash:restore: Bu cari kodu başka bir kayıtta kullanılıyor."
        )
      );
      await Promise.resolve();
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "Bu cari kodu başka bir kayıtta kullanılıyor."
    );
    expect(screen.queryByRole("status")).toBeNull();
    // The selection stays for another try.
    expect(restoreButton().textContent).toBe("1 kaydı geri getir");
    expect(restoreButton().disabled).toBe(false);
  });

  test("should grey the restore while the program is read-only", () => {
    renderUi(
      <ReadOnlyProvider
        notice={{ message: "Salt okunur", tooltip: "Lisansın süresi doldu" }}
      >
        {trash()}
      </ReadOnlyProvider>
    );
    select(0);
    expect(restoreButton().disabled).toBe(true);
    expect(restoreButton().closest("[data-read-only]")).not.toBeNull();
  });

  test("should show the list's states", () => {
    const onRetry = vi.fn();
    const view = renderUi(trash({ items: [] }));
    expect(within(grid()).getByRole("gridcell").textContent).toBe(
      "Çöp kutusu boşSilinen kayıtlar burada görünür ve geri getirilebilir."
    );
    view.rerender(trash({ items: [], isLoading: true }));
    expect(grid().getAttribute("aria-busy")).toBe("true");
    view.rerender(trash({ items: [], error: "Bağlantı koptu.", onRetry }));
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test("should sort the kinds in the provider's locale", () => {
    renderUi(
      <AppKitProvider locale="tr-TR">
        {trash({
          items: [
            ...ITEMS,
            {
              id: "s1",
              version: 1,
              kind: "Sipariş",
              label: "SP-1",
              deletedAt: "2026-12-01T08:00:00.000Z",
            },
            {
              id: "s2",
              version: 1,
              kind: "Şube",
              label: "Merkez",
              deletedAt: "2026-12-01T09:00:00.000Z",
            },
          ],
        })}
      </AppKitProvider>
    );
    fireEvent.click(screen.getByRole("combobox", { name: /^Tür/ }));
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["Tümü", "Cari", "Sipariş", "Şube", "Ürün"]);
  });

  test.each([
    ["with records", async (): Promise<void> => undefined],
    [
      "after a restore",
      async (): Promise<void> => {
        select(0);
        await restore();
      },
    ],
  ])("should pass axe in both themes %s", async (_, step) => {
    renderUi(<main>{trash()}</main>);
    await step();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should pass axe in both themes after a failed restore and when empty", async () => {
    const view = renderUi(
      <main>
        {trash({
          onRestore: () => Promise.reject(new Error("Kayıt kilitli.")),
        })}
      </main>
    );
    select(0);
    await restore();
    expect(await violationsInBothThemes()).toEqual([]);
    view.rerender(<main>{trash({ items: [] })}</main>);
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
