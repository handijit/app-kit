import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  ContextualTip,
  HelpPanel,
  StartChecklist,
  WhatsNew,
  searchHelp,
  shouldShowWhatsNew,
} from "../../lib/react";
import type { HelpArticle } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi as renderBare } from "../react-screens/ui";
import { expectNoDeadButtons, expectNoRawKeys } from "./guards";

const renderUi = (ui: ReactElement) => renderBare(<main>{ui}</main>);

type Route = { view: string };

const TOPICS: HelpArticle<Route>[] = [
  {
    id: "intake",
    title: "Araç kabul etmek",
    summary: "Plakayı yazın.",
    body: <p>Kabul anlatımı</p>,
    screens: ["home"],
    route: { view: "intake" },
    keywords: ["plaka"],
  },
  {
    id: "invoice",
    title: "Fatura kesmek",
    summary: "İş bitince kesin.",
    body: <p>Fatura anlatımı</p>,
    keywords: ["e-fatura"],
  },
  {
    id: "backup",
    title: "Yedek almak",
    summary: "Klasöre kopyalayın; fatura dahil.",
    body: <p>Yedek anlatımı</p>,
  },
];

describe("searchHelp", () => {
  test("puts the open screen first without a query", () => {
    expect(searchHelp(TOPICS, "", "home").map((t) => t.id)).toEqual([
      "intake",
      "invoice",
      "backup",
    ]);
    expect(searchHelp(TOPICS, " ").map((t) => t.id)).toEqual([
      "intake",
      "invoice",
      "backup",
    ]);
  });

  test("ranks title over keyword over summary, folds Turkish letters, needs every word", () => {
    expect(searchHelp(TOPICS, "FATURA").map((t) => t.id)).toEqual([
      "invoice",
      "backup",
    ]);
    expect(searchHelp(TOPICS, "plaka").map((t) => t.id)).toEqual(["intake"]);
    expect(searchHelp(TOPICS, "arac kabul", "home").map((t) => t.id)).toEqual([
      "intake",
    ]);
    expect(searchHelp(TOPICS, "fatura yok")).toEqual([]);
    // Equal scores keep the authored order.
    expect(searchHelp(TOPICS, "e").map((t) => t.id)).toEqual([
      "intake",
      "invoice",
      "backup",
    ]);
  });
});

describe("shouldShowWhatsNew", () => {
  test.each([
    [null, "1.2.0", false],
    ["1.2.0", "1.2.0", false],
    ["1.2.0", "1.2.1", true],
    ["1.2.0", "1.3.0", true],
    ["v1.9.9", "2.0.0", true],
    ["2.0.0", "1.9.0", false],
    ["bozuk", "1.0.0", false],
    ["1.0.0", "bozuk", false],
  ] as const)("%s → %s: %s", (lastSeen, current, expected) => {
    expect(shouldShowWhatsNew(lastSeen, current)).toBe(expected);
  });
});

describe("StartChecklist", () => {
  test("shows the first jobs with their progress; every job opens; it can be hidden", async () => {
    const spy = vi.fn();
    renderUi(
      <StartChecklist
        onDismiss={spy}
        items={[
          {
            id: "a",
            label: "Firma bilgilerinizi girin",
            isDone: true,
            onSelect: spy,
          },
          {
            id: "b",
            label: "Logonuzu ekleyin",
            actionLabel: "Ekle",
            isDone: false,
            onSelect: spy,
          },
        ]}
      />
    );

    expect(screen.getByText("1 / 2 tamamlandı")).toBeTruthy();
    expect(screen.getByText("(tamamlandı)")).toBeTruthy();
    // The canvas: a job done keeps its mark only; an open one has its button.
    expect(screen.getByRole("button", { name: "Ekle" })).toBeTruthy();
    expect(expectNoDeadButtons(document.body, spy)).toBe(2);
    expectNoRawKeys();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("is gone once every job is done", () => {
    const { container } = renderUi(
      <StartChecklist
        onDismiss={vi.fn()}
        items={[{ id: "a", label: "Bitti", isDone: true, onSelect: vi.fn() }]}
      />
    );

    expect(container.querySelector(".hd-checklist")).toBeNull();
  });
});

describe("ContextualTip and WhatsNew", () => {
  test("a tip closes for good; what's new lists the changes and closes", async () => {
    const spy = vi.fn();
    renderUi(
      <>
        <ContextualTip title="Kalemleri sürükleyin" onDismiss={spy}>
          Sırayı sürükleyerek değiştirin.
        </ContextualTip>
        <WhatsNew
          isOpen
          onClose={spy}
          items={["Fişte logo basılır.", "Raporlar gruplandı."]}
        />
      </>
    );

    expect(screen.getByRole("dialog", { name: "Yenilikler" })).toBeTruthy();
    expect(screen.getByText("Raporlar gruplandı.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Anladım" }));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Devam et" })[1] as HTMLElement
    );
    expect(spy).toHaveBeenCalledTimes(2);
    expectNoRawKeys();
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("HelpPanel", () => {
  test("lists this screen's topics first, searches offline, opens an article and its screen", async () => {
    const close = vi.fn();
    const navigate = vi.fn();
    renderUi(
      <HelpPanel<Route>
        isOpen
        onClose={close}
        topics={TOPICS}
        screen="home"
        onNavigate={navigate}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Bu ekranla ilgili" })
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Tüm konular" })).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Yardımda ara" }), {
      target: { value: "yedek" },
    });
    expect(
      screen.queryByRole("heading", { name: "Bu ekranla ilgili" })
    ).toBeNull();
    expect(screen.getByRole("button", { name: /Yedek almak/ })).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "zzz" },
    });
    expect(
      screen.getByText("Aradığınız konu bulunamadı; başka bir sözcük deneyin.")
    ).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Araç kabul etmek/ }));
    expect(screen.getByText("Kabul anlatımı")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bu ekrana git" }));
    expect(navigate).toHaveBeenCalledWith({ view: "intake" });
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Konulara dön" }));
    fireEvent.click(screen.getByRole("button", { name: /Fatura kesmek/ }));
    expect(screen.queryByRole("button", { name: "Bu ekrana git" })).toBeNull();
    expectNoRawKeys();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Yardımı kapat" }));
    });
    expect(close).toHaveBeenCalledTimes(2);
  });

  test("without a screen every topic is under all topics, and an article has no way to a screen without navigation", () => {
    renderUi(<HelpPanel<Route> isOpen onClose={vi.fn()} topics={TOPICS} />);

    expect(
      screen.queryByRole("heading", { name: "Bu ekranla ilgili" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Araç kabul etmek/ }));
    expect(screen.queryByRole("button", { name: "Bu ekrana git" })).toBeNull();
  });
});
