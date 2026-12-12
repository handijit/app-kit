import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  answerLossQuestion,
  CompaniesSettings,
  CompanyPicker,
  resetLossAcceptance,
  useUnsavedWork,
} from "../../lib/react";
import type {
  CompaniesSettingsProps,
  CompanyItem,
  CompanyPickerProps,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const COMPANIES: CompanyItem[] = [
  {
    id: "a",
    name: "Akın Ticaret",
    lastOpenedAt: "2026-12-10T07:00:00.000Z",
    archivedAt: null,
  },
  {
    id: "b",
    name: "Beta Gıda",
    lastOpenedAt: "2026-11-02T09:30:00.000Z",
    archivedAt: null,
  },
  { id: "c", name: "Cem Yapı", lastOpenedAt: null, archivedAt: null },
  {
    id: "d",
    name: "Deniz Lojistik",
    lastOpenedAt: "2026-12-11T08:00:00.000Z",
    archivedAt: "2026-12-11T09:00:00.000Z",
  },
  {
    id: "e",
    name: "Ege Tekstil",
    lastOpenedAt: "2026-12-01T08:00:00.000Z",
    archivedAt: null,
  },
];

/** A screen holding unsaved changes, as a leave guard reports it. */
const DirtyScreen = (): null => {
  useUnsavedWork(true);
  return null;
};

afterEach(() => {
  act(() => {
    answerLossQuestion(false);
  });
  resetLossAcceptance();
});

describe("CompanyPicker", () => {
  const picker = (props: Partial<CompanyPickerProps> = {}): ReactElement => (
    <CompanyPicker
      companies={COMPANIES}
      currentId="a"
      onSwitch={() => undefined}
      {...props}
    />
  );

  const trigger = (): HTMLElement =>
    screen.getByRole("button", { name: "Firma: Akın Ticaret" });

  const menuItems = (): HTMLButtonElement[] =>
    within(screen.getByRole("menu", { name: "Firma" })).getAllByRole(
      "menuitem"
    );

  test("should list the other companies in use, most recently opened first", () => {
    renderUi(picker({ onManage: () => undefined, onCreate: () => undefined }));
    fireEvent.click(trigger());
    expect(menuItems().map((item) => item.textContent)).toEqual([
      "Ege Tekstil",
      "Beta Gıda",
      "Cem Yapı",
      "Yeni firma",
      "Firmaları yönet",
    ]);
  });

  test("should switch to the chosen company", () => {
    const onSwitch = vi.fn();
    renderUi(picker({ onSwitch }));
    fireEvent.click(trigger());
    fireEvent.click(menuItems()[1] as HTMLElement);
    expect(onSwitch).toHaveBeenCalledWith("b");
  });

  test("should ask first while a screen holds unsaved changes", () => {
    const onSwitch = vi.fn();
    renderUi(
      <>
        <DirtyScreen />
        {picker({ onSwitch })}
      </>
    );
    fireEvent.click(trigger());
    fireEvent.click(menuItems()[0] as HTMLElement);
    expect(onSwitch).not.toHaveBeenCalled();
    act(() => {
      answerLossQuestion(true);
    });
    expect(onSwitch).toHaveBeenCalledWith("e");
  });

  test("should start a new company and open Settings › Companies", () => {
    const onCreate = vi.fn();
    const onManage = vi.fn();
    renderUi(picker({ onCreate, onManage }));
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitem", { name: "Yeni firma" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitem", { name: "Firmaları yönet" }));
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  test("should disable a new company and say why", () => {
    const onCreate = vi.fn();
    renderUi(
      picker({
        onCreate,
        createBlockedReason: "Çoklu firma anahtarı gerekir",
      })
    );
    fireEvent.click(trigger());
    const create = screen.getByRole<HTMLButtonElement>("menuitem", {
      name: "Yeni firma — Çoklu firma anahtarı gerekir",
    });
    expect(create.disabled).toBe(true);
  });

  test("should be only the name with one company and nothing to manage", () => {
    renderUi(picker({ companies: [COMPANIES[0] as CompanyItem] }));
    expect(screen.queryByRole("button")).toBeNull();
    const name = document.querySelector(".hd-company-picker") as HTMLElement;
    expect(name.tagName).toBe("SPAN");
    expect(name.getAttribute("aria-label")).toBe("Firma: Akın Ticaret");
    expect(name.textContent).toBe("Akın Ticaret");
  });

  test("should draw an empty name for an unknown current company", () => {
    renderUi(picker({ currentId: "gone", companies: [] }));
    expect(
      document.querySelector(".hd-company-picker")?.getAttribute("aria-label")
    ).toBe("Firma: ");
  });

  test.each([
    ["as a menu", (): ReactElement => picker({ onManage: () => undefined })],
    [
      "as a name",
      (): ReactElement => picker({ companies: [COMPANIES[0] as CompanyItem] }),
    ],
  ])("should pass axe in both themes %s", async (_, make) => {
    renderUi(<main>{make()}</main>);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should pass axe in both themes with its menu open", async () => {
    renderUi(<main>{picker({ onCreate: () => undefined })}</main>);
    fireEvent.click(trigger());
    // ui portals the menu to the body, outside the page's landmarks: scanned on its own.
    expect(await violationsInBothThemes(screen.getByRole("main"))).toEqual([]);
    expect(await violationsInBothThemes(screen.getByRole("menu"))).toEqual([]);
  });
});

describe("CompaniesSettings", () => {
  const settings = (
    props: Partial<CompaniesSettingsProps> = {}
  ): ReactElement => (
    <CompaniesSettings
      companies={COMPANIES}
      currentId="a"
      onSwitch={() => undefined}
      onCreate={() => undefined}
      onRename={() => undefined}
      onArchive={() => undefined}
      onUnarchive={() => undefined}
      {...props}
    />
  );

  const rows = (): HTMLElement[] =>
    within(screen.getByRole("region", { name: "Firmalar" })).getAllByRole(
      "listitem"
    );

  const rowOf = (name: string): HTMLElement =>
    rows().find((row) => row.textContent?.includes(name)) as HTMLElement;

  const dialog = (): HTMLElement => screen.getByRole("dialog");

  const submit = async (name: string): Promise<void> => {
    fireEvent.change(within(dialog()).getByRole("textbox"), {
      target: { value: name },
    });
    await act(async () => {
      fireEvent.click(within(dialog()).getByRole("button", { name: "Kaydet" }));
      await Promise.resolve();
    });
  };

  test("should list every company, archived ones last, most recently opened first", () => {
    renderUi(settings());
    expect(
      rows().map(
        (row) => row.querySelector(".hd-companies__name")?.textContent ?? ""
      )
    ).toEqual([
      "Akın TicaretAçıkSon açılış 10.12.2026",
      "Ege TekstilSon açılış 01.12.2026",
      "Beta GıdaSon açılış 02.11.2026",
      "Cem YapıHiç açılmadı",
      "Deniz LojistikArşivdeSon açılış 11.12.2026",
    ]);
    expect(
      within(rowOf("Akın")).getByRole("button", { name: "Arşivle" })
    ).toHaveProperty("disabled", true);
    expect(
      within(rowOf("Akın"))
        .getByRole("button", { name: "Arşivle" })
        .getAttribute("title")
    ).toBe("Açık olan firma arşivlenemez; önce başka bir firmaya geçin.");
    expect(
      within(rowOf("Akın")).queryByRole("button", { name: "Bu firmaya geç" })
    ).toBeNull();
    expect(
      within(rowOf("Deniz")).queryByRole("button", { name: "Bu firmaya geç" })
    ).toBeNull();
    expect(
      within(rowOf("Ege"))
        .getByRole("button", { name: "Arşivle" })
        .getAttribute("title")
    ).toBeNull();
  });

  test("should switch, archive and bring back a company", () => {
    const onSwitch = vi.fn();
    const onArchive = vi.fn();
    const onUnarchive = vi.fn();
    renderUi(settings({ onSwitch, onArchive, onUnarchive }));
    fireEvent.click(
      within(rowOf("Beta")).getByRole("button", { name: "Bu firmaya geç" })
    );
    expect(onSwitch).toHaveBeenCalledWith("b");
    fireEvent.click(
      within(rowOf("Ege")).getByRole("button", { name: "Arşivle" })
    );
    expect(onArchive).toHaveBeenCalledWith("e");
    fireEvent.click(
      within(rowOf("Deniz")).getByRole("button", { name: "Arşivden çıkar" })
    );
    expect(onUnarchive).toHaveBeenCalledWith("d");
  });

  test("should ask before switching while a screen holds unsaved changes", () => {
    const onSwitch = vi.fn();
    renderUi(
      <>
        <DirtyScreen />
        {settings({ onSwitch })}
      </>
    );
    fireEvent.click(
      within(rowOf("Cem")).getByRole("button", { name: "Bu firmaya geç" })
    );
    expect(onSwitch).not.toHaveBeenCalled();
    act(() => {
      answerLossQuestion(true);
    });
    expect(onSwitch).toHaveBeenCalledWith("c");
  });

  test("should make a company of the name asked", async () => {
    const onCreate = vi.fn(() => Promise.resolve());
    renderUi(settings({ onCreate }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Yeni firma" }));
    expect(within(dialog()).getByRole("heading").textContent).toBe(
      "Yeni firma"
    );
    expect(within(dialog()).getByRole<HTMLInputElement>("textbox").value).toBe(
      ""
    );
    await submit("  Fırat İnşaat ");
    expect(onCreate).toHaveBeenCalledWith("Fırat İnşaat");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("should rename a company", async () => {
    const onRename = vi.fn();
    const onCreate = vi.fn();
    renderUi(settings({ onRename, onCreate }));
    fireEvent.click(
      within(rowOf("Beta")).getByRole("button", { name: "Adını değiştir" })
    );
    expect(within(dialog()).getByRole("heading").textContent).toBe(
      "Firmanın adını değiştir"
    );
    expect(within(dialog()).getByRole<HTMLInputElement>("textbox").value).toBe(
      "Beta Gıda"
    );
    await submit("Beta Gıda A.Ş.");
    expect(onRename).toHaveBeenCalledWith("b", "Beta Gıda A.Ş.");
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("should close the question on Vazgeç", () => {
    const onCreate = vi.fn();
    renderUi(settings({ onCreate }));
    fireEvent.click(screen.getByRole("button", { name: "Yeni firma" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onCreate).not.toHaveBeenCalled();
  });

  test("should disable a new company and say why", () => {
    renderUi(settings({ createBlockedReason: "Çoklu firma anahtarı gerekir" }));
    const create = screen.getByRole<HTMLButtonElement>("button", {
      name: "Yeni firma",
    });
    expect(create.disabled).toBe(true);
    expect(create.getAttribute("title")).toBe("Çoklu firma anahtarı gerekir");
    expect(document.querySelector(".hd-companies__note")?.textContent).toBe(
      "Çoklu firma anahtarı gerekir"
    );
  });

  test("should say there is no company yet", () => {
    renderUi(settings({ companies: [] }));
    expect(screen.queryByRole("list")).toBeNull();
    expect(document.querySelector(".hd-companies__note")?.textContent).toBe(
      "Henüz firma yok"
    );
  });

  test("should write the last opening as a Turkish day", () => {
    renderUi(settings({ companies: [COMPANIES[1] as CompanyItem] }));
    expect(rows()[0]?.textContent).toContain("Son açılış 02.11.2026");
  });

  test.each([
    ["with companies", {}],
    [
      "blocked and empty",
      { companies: [], createBlockedReason: "Anahtar gerekir" },
    ],
  ])("should pass axe in both themes %s", async (_, props) => {
    renderUi(<main>{settings(props)}</main>);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should pass axe in both themes while asking a name", async () => {
    renderUi(<main>{settings()}</main>);
    fireEvent.click(screen.getByRole("button", { name: "Yeni firma" }));
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
