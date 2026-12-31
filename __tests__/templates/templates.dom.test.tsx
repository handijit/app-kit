import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import type { SettingsSectionId } from "../../lib/react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  HOME_LIST_LIMIT,
  HomePage,
  ListPage,
  RecordPage,
  ReportsList,
  SettingsPage,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi as renderBare } from "../react-screens/ui";
import { expectNoDeadButtons, expectNoRawKeys } from "./guards";

/** A template inside the shell's main landmark, as a program draws it. */
const renderUi = (ui: ReactElement) => {
  const result = renderBare(<main>{ui}</main>);
  return {
    ...result,
    rerender: (next: ReactElement) => result.rerender(<main>{next}</main>),
  };
};

const rows = (count: number, onOpen: () => void) =>
  Array.from({ length: count }, (_, index) => ({
    id: String(index),
    title: `34 ABC ${String(100 + index)} · Müşteri ${String(index)}`,
    meta: "Kabul 09:30",
    status: { label: "İşlemde", tone: "info" as const },
    onOpen,
  }));

describe("HomePage", () => {
  test("a failure shows exactly the screen's one sentence and the retry", () => {
    const retry = vi.fn();
    renderUi(
      <HomePage
        primaryAction={{ label: "Araç kabul", onClick: vi.fn() }}
        tiles={[]}
        nextUp={[]}
        error="Bugünün işleri yüklenemedi. Yeniden deneyin."
        onRetry={retry}
      />
    );

    expect(screen.getByRole("alert").textContent).toBe(
      "Bugünün işleri yüklenemedi. Yeniden deneyin.Yeniden dene"
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  const home = (
    spy: () => void,
    extra: Partial<Parameters<typeof HomePage>[0]> = {}
  ) => (
    <HomePage
      subtitle="Pazartesi"
      primaryAction={{ label: "Araç kabul", onClick: spy }}
      tiles={[
        {
          id: "w",
          label: "Onay bekleyen",
          count: 3,
          tone: "warning",
          onOpen: spy,
        },
        { id: "a", label: "Toplam", count: 11553, onOpen: spy },
        { id: "m", label: "Kasa", count: "12.450 TL", onOpen: spy },
      ]}
      nextUp={rows(12, spy)}
      onShowAll={spy}
      checklist={<p>liste</p>}
      tip={<p>ipucu</p>}
      {...extra}
    />
  );

  test("brings the rest of the waiting rows when there is no list to go to", () => {
    const { rerender } = renderUi(home(vi.fn()));
    // Its own list is the way to them.
    expect(screen.queryByText("Daha fazla göster")).toBeNull();
    const page = { ...home(vi.fn()).props } as Parameters<typeof HomePage>[0];
    delete page.onShowAll;
    rerender(<HomePage {...page} />);
    expect(screen.getAllByText(/^34 ABC/)).toHaveLength(HOME_LIST_LIMIT);
    expect(screen.getByText("12 işten ilk 10 tanesi")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Daha fazla göster" }));
    expect(screen.getAllByText(/^34 ABC/)).toHaveLength(12);
    expect(screen.queryByText(/gösteriliyor/)).toBeNull();
  });

  test("answers what to do now: one primary, counted tiles, ten waiting rows; every button works", async () => {
    const spy = vi.fn();
    renderUi(home(spy));

    expect(
      screen.getByRole("heading", { level: 1, name: "Bugün" })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Sırada ne var?" })
    ).toBeTruthy();
    expect(screen.getAllByText(/^34 ABC/)).toHaveLength(HOME_LIST_LIMIT);
    expect(screen.getByText("ipucu")).toBeTruthy();
    expect(screen.getByText("12.450 TL")).toBeTruthy();
    expectNoRawKeys();
    expect(expectNoDeadButtons(document.body, spy)).toBe(
      1 + 3 + 1 + HOME_LIST_LIMIT
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  // Guard: six tiles in a row broke their labels in two and set each sum in a size of its own.
  test.each([
    [1, "1"],
    [4, "4"],
    [5, "3"],
    [6, "3"],
    [7, "4"],
    [9, "3"],
  ])(
    "%d tiles stand %s by row, never more than four, every figure as large as the longest allows",
    (count, columns) => {
      const { rerender } = renderUi(home(vi.fn()));
      rerender(
        <HomePage
          {...home(vi.fn()).props}
          tiles={Array.from({ length: count }, (_, index) => ({
            id: String(index),
            label: `Kutu ${String(index)}`,
            count: index === 0 ? "1.012.450,00 TL" : index,
            onOpen: vi.fn(),
          }))}
        />
      );
      const { style } = screen.getByRole("button", { name: /^Kutu 0/ })
        .parentElement?.parentElement as HTMLElement;
      expect(style.getPropertyValue("--app-tile-columns")).toBe(columns);
      expect(style.getPropertyValue("--app-count-length")).toBe("15");
    }
  );

  test("a waiting row says its amount at its end", () => {
    const { rerender } = renderUi(home(vi.fn()));
    rerender(
      <HomePage
        {...home(vi.fn()).props}
        nextUp={[
          {
            id: "1",
            title: "IE000038",
            amount: "1.250,00 TL",
            onOpen: vi.fn(),
          },
          { id: "2", title: "IE000039", onOpen: vi.fn() },
        ]}
      />
    );
    const rowOf = (name: string) =>
      screen.getByRole("button", { name }).closest("li");
    expect(rowOf("IE000038")?.lastElementChild?.textContent).toBe(
      "1.250,00 TL"
    );
    expect(rowOf("IE000039")?.textContent).toBe("IE000039");
  });

  test("a waiting row without a step of its own is opened by its title, one link and no second button", () => {
    const open = vi.fn();
    renderUi(
      home(vi.fn(), { nextUp: [{ id: "x", title: "IE000038", onOpen: open }] })
    );
    const row = screen.getByText("IE000038").closest("li") as HTMLElement;
    const link = within(row).getByRole("button");
    expect(link.textContent).toBe("IE000038");
    expect(link.hasAttribute("data-ui-record-link")).toBe(true);
    // A button of the page's tab order: the browser presses it on Enter and Space.
    expect(link.tagName).toBe("BUTTON");
    link.focus();
    expect(document.activeElement).toBe(link);
    fireEvent.click(link);
    expect(open).toHaveBeenCalledTimes(1);
  });

  test("every waiting row can be opened: one with an empty title keeps its button", () => {
    const open = vi.fn();
    const step = vi.fn();
    renderUi(
      home(vi.fn(), {
        nextUp: [
          { id: "x", title: " ", meta: "Yanıt bekliyor", onOpen: open },
          {
            id: "y",
            title: "IE000039",
            onOpen: open,
            action: { label: "Ara", onClick: step },
          },
        ],
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Aç" }));
    fireEvent.click(screen.getByRole("button", { name: "IE000039" }));
    expect(open).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Ara" }));
    expect(step).toHaveBeenCalledTimes(1);
  });

  test("an empty list says what to do and offers it; without an action it says so alone", () => {
    const spy = vi.fn();
    const { rerender } = renderUi(
      home(spy, {
        nextUp: [],
        title: "Pano",
        nextUpTitle: "Bekleyenler",
        emptyNextUp: {
          text: "Bugün iş yok.",
          tip: (
            <button type="button" onClick={spy}>
              Araç kabul et
            </button>
          ),
        },
      })
    );

    expect(screen.queryByRole("button", { name: "Tümü" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Araç kabul et" }));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "Bekleyenler" })).toBeTruthy();
    rerender(
      home(spy, {
        nextUp: [],
        onShowAll: undefined,
        checklist: undefined,
        tip: undefined,
      })
    );
    expect(screen.getByText("Bekleyen iş yok.")).toBeTruthy();
    rerender(home(spy, { nextUp: [{ id: "x", title: "Tek", onOpen: spy }] }));
    expect(screen.getByRole("button", { name: "Tek" })).toBeTruthy();
  });
});

const TABS = [
  { id: "open", label: "Açık", count: 3 },
  { id: "all", label: "Tümü", count: 9 },
];

const List = ({
  spy,
  isEmpty = false,
  isFiltered = false,
  hasExtras = true,
}: {
  spy: () => void;
  isEmpty?: boolean;
  isFiltered?: boolean;
  hasExtras?: boolean;
}): ReactElement => {
  const [tab, setTab] = useState("open");
  const [query, setQuery] = useState("");
  return (
    <ListPage
      title="İş emirleri"
      primaryAction={
        hasExtras ? { label: "Yeni iş emri", onClick: spy } : undefined
      }
      tabs={
        hasExtras ? { items: TABS, activeId: tab, onChange: setTab } : undefined
      }
      search={{
        value: query,
        onChange: setQuery,
        placeholder: "Plaka, müşteri ya da telefon",
      }}
      onOpenFilter={hasExtras ? spy : undefined}
      moreActions={
        hasExtras
          ? [{ id: "deleted", label: "Silinenleri göster", onSelect: spy }]
          : undefined
      }
      isEmpty={isEmpty}
      empty={{
        title: "Henüz iş emri yok.",
        description: "İlk iş emrini araç kabulle açın.",
        action: hasExtras ? { label: "Araç kabul", onClick: spy } : undefined,
      }}
      isFiltered={isFiltered}
      onClearFilter={spy}
    >
      <button type="button" onClick={spy}>
        34 ABC 123
      </button>
    </ListPage>
  );
};

describe("ListPage", () => {
  test.each([
    ["loading", { isLoading: true }],
    ["failed", { error: "İş emirleri yüklenemedi." }],
  ] as const)(
    "while the list is %s its tabs draw no count, never a false 0",
    (_state, extra) => {
      renderUi(
        <ListPage
          title="İş emirleri"
          tabs={{
            items: [
              { id: "open", label: "Açık", count: 0 },
              { id: "all", label: "Tümü", count: null },
            ],
            activeId: "open",
            onChange: vi.fn(),
          }}
          search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
          empty={{ title: "Yok" }}
          {...extra}
        >
          <p>tablo</p>
        </ListPage>
      );

      expect(screen.getByRole("tab", { name: "Açık" }).textContent).toBe(
        "Açık"
      );
      expect(screen.getByRole("tab", { name: "Tümü" }).textContent).toBe(
        "Tümü"
      );
    }
  );

  // 8.17: the tabs do not narrow and jump each time the list loads again.
  test("the last counts stay while the list loads again, also on a page opened anew; not after an error", () => {
    const list = (
      counts: readonly (number | null)[],
      extra: { isLoading?: boolean; error?: string } = {},
      key = "a"
    ): ReactElement => (
      <AppKitProvider>
        <ListPage
          key={key}
          title="Servis fişleri"
          tabs={{
            items: [
              { id: "open", label: "Açık", count: counts[0] ?? null },
              { id: "all", label: "Tümü", count: counts[1] ?? null },
              { id: "rules", label: "Kurallar" },
            ],
            activeId: "open",
            onChange: vi.fn(),
          }}
          search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
          empty={{ title: "Yok" }}
          {...extra}
        >
          <p>tablo</p>
        </ListPage>
      </AppKitProvider>
    );
    const drawn = (): (string | null)[] =>
      screen.getAllByRole("tab").map((tab) => tab.textContent);
    const { rerender } = renderUi(list([0, 0], { isLoading: true }));
    expect(drawn()).toEqual(["Açık", "Tümü", "Kurallar"]);

    rerender(list([4, 46]));
    expect(drawn()).toEqual(["Açık4", "Tümü46", "Kurallar"]);
    rerender(list([0, null], { isLoading: true }));
    expect(drawn()).toEqual(["Açık4", "Tümü46", "Kurallar"]);
    // The list came before its counts.
    rerender(list([null, null]));
    expect(drawn()).toEqual(["Açık4", "Tümü46", "Kurallar"]);

    rerender(list([5, 47]));
    rerender(list([null, null], { isLoading: true }, "b"));
    expect(drawn()).toEqual(["Açık5", "Tümü47", "Kurallar"]);

    rerender(list([5, 47], { error: "Yüklenemedi." }, "b"));
    expect(drawn()).toEqual(["Açık", "Tümü", "Kurallar"]);
  });

  test("a counted tab has the same room before its count comes and after, of 1, 3 or 5 digits", () => {
    const rooms = (
      count: number | null,
      more: { countDigits?: number } = {}
    ): string[] => {
      cleanup();
      renderUi(
        <AppKitProvider>
          <ListPage
            title="Müşteriler"
            tabs={{
              items: [
                {
                  id: "few",
                  label: "Borçlu",
                  count: count === null ? null : 7,
                },
                { id: "all", label: "Tümü", count, ...more },
                { id: "rules", label: "Kurallar" },
              ],
              activeId: "all",
              onChange: vi.fn(),
            }}
            search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
            empty={{ title: "Yok" }}
            isLoading={count === null}
          >
            <p>tablo</p>
          </ListPage>
        </AppKitProvider>
      );
      return screen.getAllByRole("tab").map((tab) => {
        const slot = tab.querySelector<HTMLElement>("[class*=slot]");
        return slot === null
          ? "none"
          : slot.style.getPropertyValue("--ui-status-tab-digits");
      });
    };
    // The very first opening on a computer: the room is there, the number is not. Half a digit is for the dot of
    // "50.000" (ui 4.25.1).
    expect(rooms(null)).toEqual(["5.5", "5.5", "none"]);
    expect(screen.getAllByRole("tab")[1]?.textContent).toBe("Tümü");
    for (const count of [7, 340, 50_000]) {
      expect(rooms(count)).toEqual(["5.5", "5.5", "none"]);
      expect(screen.getAllByRole("tab")[1]?.textContent).toBe(
        `Tümü${count.toLocaleString("tr-TR")}`
      );
    }
    // A list that is known to hold more says so.
    expect(rooms(null, { countDigits: 7 })).toEqual(["5.5", "8", "none"]);
    // Nothing is kept on the computer for it.
    expect(localStorage.length).toBe(0);
  });

  test.each([
    ["nothing beside the search draws no box", {}, false],
    ["a filter", { onOpenFilter: () => undefined }, true],
    [
      "a print button",
      { moreActions: [{ id: "print", label: "Yazdır", onSelect: vi.fn() }] },
      true,
    ],
    [
      "a menu",
      { moreActions: [{ id: "x", label: "Silinenler", onSelect: vi.fn() }] },
      true,
    ],
  ])("the toolbar: %s", (_name, extra, isThere) => {
    const { container } = renderUi(
      <ListPage
        title="Sayımlar"
        search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
        empty={{ title: "Yok" }}
        {...extra}
      >
        <p>tablo</p>
      </ListPage>
    );
    expect(container.querySelector(".hd-list__tools") !== null).toBe(isThere);
  });

  test("title, counted tabs, the search in its place, the table; every button works", async () => {
    const spy = vi.fn();
    renderUi(<List spy={spy} />);

    expect(
      screen.getByRole("tab", { name: /^Açık/ }).getAttribute("aria-selected")
    ).toBe("true");
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Plaka, müşteri ya da telefon" }),
      {
        target: { value: "34" },
      }
    );
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe(
      "34"
    );
    fireEvent.click(screen.getByRole("button", { name: "Diğer işlemler" }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Silinenleri göster" })
    );
    expect(spy).toHaveBeenCalledTimes(1);
    expectNoRawKeys();
    expectNoDeadButtons(document.body, spy);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("an empty list offers its action, a filtered one offers to clear the filter", () => {
    const spy = vi.fn();
    const { rerender } = renderUi(<List spy={spy} isEmpty />);

    expect(screen.getByText("Henüz iş emri yok.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Araç kabul" }));
    rerender(<List spy={spy} isEmpty isFiltered />);
    fireEvent.click(screen.getByRole("button", { name: "Süzgeci temizle" }));
    expect(spy).toHaveBeenCalledTimes(2);
    rerender(<List spy={spy} isEmpty hasExtras={false} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  test("8.36.6: a narrowed list says so in its toolbar, unless the search box already does", async () => {
    const spy = vi.fn();
    const { rerender } = renderUi(<List spy={spy} />);
    const clear = (): HTMLElement | null =>
      screen.queryByRole("button", { name: "Süzgeci temizle" });

    expect(clear()).toBeNull();
    rerender(<List spy={spy} isFiltered />);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(clear()!);
    expect(spy).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "34" },
    });
    expect(clear()).toBeNull();
    // Without a search box there is nothing else to say it.
    rerender(
      <ListPage
        title="Kurallar"
        panel={undefined}
        search={undefined as never}
        empty={{ title: "Yok." }}
        isFiltered
        onClearFilter={spy}
      >
        <p>Satır</p>
      </ListPage>
    );
    expect(clear()).not.toBeNull();
  });
});

describe("RecordPage", () => {
  test("no line of the head ends between an amount and its currency", () => {
    const page = (meta: ReactElement | string) => (
      <RecordPage
        title="Kira · 5.820,00 TL"
        meta={meta}
        tabs={[{ id: "a", label: "Özet", content: "İçerik" }]}
      />
    );
    const { rerender } = renderBare(
      page("12.12.2026 · 5.820,00 TL · 34 ABC 123")
    );
    expect(screen.getByRole("heading").textContent).toBe(
      "Kira · 5.820,00\u00a0TL"
    );
    expect(screen.getByText(/34 ABC/u).textContent).toBe(
      "12.12.2026 · 5.820,00\u00a0TL · 34 ABC 123"
    );
    rerender(page(<b>5.820,00 TL</b>));
    expect(screen.getByText("5.820,00 TL").textContent).toBe("5.820,00 TL");
  });

  const record = (
    spy: () => void,
    extra: Partial<Parameters<typeof RecordPage>[0]> = {}
  ) => (
    <RecordPage
      title="34 ABC 123 · Ahmet Yılmaz"
      status={{ label: "Onay bekliyor", tone: "warning" }}
      meta="Kabul 14.12.2026"
      stages={[
        { id: "a", label: "Kabul" },
        { id: "b", label: "Onay" },
      ]}
      currentStageId="b"
      back={{ label: "İş emirleri", onClick: spy }}
      nextStep={{ label: "Onaya gönder", onClick: spy }}
      actions={[
        { id: "delete", label: "Sil", onSelect: spy, isDanger: true },
        { id: "print", label: "Yazdır", onSelect: spy },
      ]}
      tabs={[
        { id: "summary", label: "Özet", content: <p>Özet içeriği</p> },
        {
          id: "lines",
          label: "Kalemler",
          count: 4,
          content: <p>Kalem içeriği</p>,
        },
      ]}
      side={<p>Müşteri özeti</p>}
      {...extra}
    />
  );

  test("draws the stages under the actions on request (8.21)", () => {
    renderUi(record(vi.fn(), { stagesAt: "beside" }));
    const next = screen.getByRole("button", { name: "Onaya gönder" });
    const stages = screen.getByText("Kabul").closest("ol");
    expect(stages?.parentElement?.contains(next)).toBe(true);
  });

  test("the identity, the next step, ⋯ with delete last, the tabs and the side; every button works", async () => {
    const spy = vi.fn();
    renderUi(record(spy));

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "34 ABC 123 · Ahmet Yılmaz",
      })
    ).toBeTruthy();
    expect(screen.getByText("Müşteri özeti")).toBeTruthy();
    // 4.1: print stands beside the next step; the menu keeps the rest.
    expect(screen.getByRole("button", { name: "Yazdır" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Diğer işlemler" }));
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Sil"]);
    act(() => {
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    });
    fireEvent.click(screen.getByRole("tab", { name: /^Kalemler/ }));
    expect(screen.getByText("Kalem içeriği")).toBeTruthy();
    expectNoRawKeys();
    expectNoDeadButtons(document.body, spy);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("a finished record has no next step and no way back; the main column fills the page", () => {
    renderUi(
      record(vi.fn(), {
        back: undefined,
        nextStep: undefined,
        actions: undefined,
        side: undefined,
      })
    );

    expect(screen.queryByRole("button", { name: "İş emirleri" })).toBeNull();
    expect(
      document
        .querySelector(".hd-record__layout")
        ?.hasAttribute("data-has-side")
    ).toBe(false);
  });
});

type Id = SettingsSectionId;

const Settings = ({ spy }: { spy: () => void }): ReactElement => {
  const [current, setCurrent] = useState<Id>("company");
  return (
    <SettingsPage
      sections={[
        {
          id: "company",
          label: "Firma",
          content: <p>Firma alanları</p>,
          onSave: spy,
          isDirty: true,
        },
        {
          id: "backup",
          content: <p>Yedek alanları</p>,
          onSave: spy,
          nothingToSave: undefined,
        } as never,
      ]}
      current={current}
      onSelect={setCurrent}
      nothingToSave="Kaydedilecek değişiklik yok."
    />
  );
};

describe("SettingsPage", () => {
  test("sections at the left, each a card with its save; no Özellikler (4.0)", async () => {
    const spy = vi.fn();
    renderUi(<Settings spy={spy} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Ayarlar" })
    ).toBeTruthy();
    // The canvas: every section is a card with its own save; the list scrolls to one.
    const company = document.getElementById(
      "hd-settings-company"
    ) as HTMLElement;
    const backup = document.getElementById("hd-settings-backup") as HTMLElement;
    fireEvent.click(within(company).getByRole("button", { name: "Kaydet" }));
    expect(spy).toHaveBeenCalledTimes(1);
    expectNoDeadButtons(document.body, spy);
    fireEvent.click(screen.getByRole("button", { name: "Yedekleme" }));
    expect(
      screen
        .getByRole("button", { name: "Yedekleme" })
        .getAttribute("aria-current")
    ).toBe("page");
    const idle = within(backup).getByRole("button", { name: "Kaydet" });
    expect(idle.getAttribute("aria-disabled")).toBe("true");
    expect(idle).toHaveProperty(
      "textContent",
      "KaydetKaydedilecek değişiklik yok."
    );
    // One primary per view (TASARIM §6): only the section with changes offers its Kaydet as one.
    expect(
      Array.from(document.querySelectorAll('[class*="ui-button--primary"]'))
    ).toEqual([within(company).getByRole("button", { name: "Kaydet" })]);
    // 4.0 (ORTAK §8): no feature switches, so no Özellikler and no switch rows.
    expect(screen.queryByRole("button", { name: "Özellikler" })).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expectNoRawKeys();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("6.0: Enter in a one-line field is the section's Kaydet; a clean section ignores it", async () => {
    const save = vi.fn();
    renderUi(
      <SettingsPage
        sections={[
          {
            id: "company",
            label: "Firma",
            content: (
              <>
                <input aria-label="Unvan" />
                <input aria-label="Vergi no" aria-invalid="true" />
                <textarea aria-label="Adres" />
              </>
            ),
            onSave: save,
            isDirty: true,
          },
          {
            id: "backup",
            content: <input aria-label="Klasör" />,
            onSave: save,
          },
        ]}
        current="company"
        onSelect={vi.fn()}
      />
    );
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Adres" }), {
      key: "Enter",
    });
    expect(save).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Klasör" }), {
      key: "Enter",
    });
    expect(save).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Unvan" }), {
      key: "Enter",
    });
    expect(save).toHaveBeenCalledTimes(1);
    // The focus moves once the save has ended, on a timer of its own.
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Vergi no" })
      );
    });
  });

  test("a section without save draws none", () => {
    renderUi(
      <SettingsPage
        title="Seçenekler"
        sections={[{ id: "company", label: "Firma", content: <p>Firma</p> }]}
        current="company"
        onSelect={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: "Kaydet" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Seçenekler" })).toBeTruthy();
  });

  test("opened on a section, its pane shows that card at once; on the first, it stays (3.1.3)", () => {
    // jsdom draws no styles: the pane is a scrolling wrapper here, as the shell's content is.
    const scrollTo = vi.fn();
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scrollTo as never;
    try {
      const page = (current: Id): ReactElement => (
        <div style={{ overflowY: "auto" }}>
          <SettingsPage
            sections={[
              { id: "company", label: "Firma", content: <p>Firma</p> },
              { id: "backup", content: <p>Yedek</p> },
            ]}
            current={current}
            onSelect={vi.fn()}
          />
        </div>
      );
      const first = renderUi(page("company"));
      expect(scrollTo).not.toHaveBeenCalled();
      first.unmount();
      renderUi(page("backup"));
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
      fireEvent.click(screen.getByRole("button", { name: "Firma" }));
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "smooth" });
    } finally {
      HTMLElement.prototype.scrollTo = original;
    }
  });

  test("the chosen card stays in view while the cards above it grow, until the user scrolls (3.1.4)", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scrollTo as never;
    let grew: () => void = () => undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          grew = callback;
        }
        observe = observe;
        disconnect = disconnect;
      }
    );
    try {
      const { unmount } = renderUi(
        <div style={{ overflowY: "auto" }}>
          <SettingsPage
            sections={[
              { id: "company", label: "Firma", content: <p>Firma</p> },
              { id: "backup", content: <p>Yedek</p> },
            ]}
            current="backup"
            onSelect={vi.fn()}
          />
        </div>
      );
      expect(observe).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      // Firma's fields arrive: the pane follows Yedek.
      grew();
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({
        top: 0,
        behavior: "instant",
      });
      // The user scrolls: the pane is theirs (the wheel bubbles to the scrolling wrapper).
      fireEvent.wheel(
        document.querySelector(".hd-settings__content") as HTMLElement
      );
      grew();
      expect(scrollTo).toHaveBeenCalledTimes(2);
      // A choice pins again; a quiet while lets it go.
      fireEvent.click(screen.getByRole("button", { name: "Firma" }));
      grew();
      expect(scrollTo).toHaveBeenCalledTimes(4);
      vi.advanceTimersByTime(1500);
      grew();
      expect(scrollTo).toHaveBeenCalledTimes(4);
      unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      HTMLElement.prototype.scrollTo = original;
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  test("a page without cards watches nothing and has no pane to free", () => {
    const observe = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = observe;
        disconnect = vi.fn();
      }
    );
    try {
      const { unmount } = renderUi(
        <SettingsPage sections={[]} current="company" onSelect={vi.fn()} />
      );
      expect(observe).not.toHaveBeenCalled();
      unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("without ResizeObserver the page still opens on its card", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const scrollTo = vi.fn();
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scrollTo as never;
    try {
      renderUi(
        <div style={{ overflowY: "auto" }}>
          <SettingsPage
            sections={[
              { id: "company", label: "Firma", content: <p>Firma</p> },
              { id: "backup", content: <p>Yedek</p> },
            ]}
            current="backup"
            onSelect={vi.fn()}
          />
        </div>
      );
      expect(scrollTo).toHaveBeenCalledTimes(1);
    } finally {
      HTMLElement.prototype.scrollTo = original;
      vi.unstubAllGlobals();
    }
  });

  test("an unknown section shows nothing to save", () => {
    renderUi(
      <SettingsPage sections={[]} current="company" onSelect={vi.fn()} />
    );

    expect(screen.queryByRole("button", { name: "Kaydet" })).toBeNull();
  });
});

describe("ReportsList", () => {
  test("grouped reports, a name and a sentence each; every report opens", async () => {
    const spy = vi.fn();
    renderUi(
      <ReportsList
        groups={[
          {
            id: "work",
            title: "İş",
            reports: [
              {
                id: "a",
                title: "Günlük iş özeti",
                description: "Bugünün işleri.",
                onOpen: spy,
              },
            ],
          },
          {
            id: "money",
            title: "Para",
            reports: [
              {
                id: "b",
                title: "Tahsilatlar",
                description: "Alınan ödemeler.",
                onOpen: spy,
              },
            ],
          },
          { id: "none", title: "Boş", reports: [] },
        ]}
      />
    );

    expect(screen.getByRole("heading", { name: "İş" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Boş" })).toBeNull();
    expect(expectNoDeadButtons(document.body, spy)).toBe(2);
    expectNoRawKeys();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("no report says so", () => {
    renderUi(<ReportsList title="Dökümler" groups={[]} />);

    expect(screen.getByText("Henüz rapor yok.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Dökümler" })).toBeTruthy();
  });
});

describe("SettingsPage (4.0): no feature switches", () => {
  test("takes no features prop", () => {
    const props: Parameters<typeof SettingsPage>[0] = {
      sections: [],
      current: "company",
      onSelect: vi.fn(),
      // @ts-expect-error 4.0: the Özellikler section is gone
      features: [],
    };
    expect(props.sections).toEqual([]);
  });
});
