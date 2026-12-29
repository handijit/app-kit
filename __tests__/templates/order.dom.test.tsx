import { readFileSync } from "node:fs";

import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  CalendarBoard,
  CardScope,
  ContentCard,
  HomePage,
  ListPage,
  RecordPage,
  ReportsList,
  TableCard,
  useInCard,
} from "../../lib/react";
import { renderUi as renderBare } from "../react-screens/ui";

// The order rules of TASARIM §6, guarded where app-kit draws them: every page's content sits in
// a card, one rhythm (the stylesheet's guard), print in sight.

const renderUi = (ui: ReactElement) => renderBare(<main>{ui}</main>);

/** The nearest card around an element (a `.hd-card` that is not flat, a list's body, a side). */
const cardOf = (element: Element): Element | null =>
  element.closest(
    ".hd-card:not(.hd-card--flat), .hd-list__body, .hd-record__side, .hd-settings-page__card"
  );

const Probe = (): ReactElement => <p>{useInCard() ? "kartta" : "zeminde"}</p>;

describe("ContentCard and TableCard", () => {
  test("a content card is a card with its heading and tools; inside a card it is flat", () => {
    renderUi(
      <ContentCard
        title="Müşteri"
        actions={<button type="button">Düzenle</button>}
        testId="outer"
      >
        <Probe />
        <ContentCard testId="inner">
          <p>İç</p>
        </ContentCard>
      </ContentCard>
    );

    const outer = screen.getByTestId("outer");
    expect(outer.className).toBe("hd-card");
    expect(outer.getAttribute("aria-labelledby")).toBe(
      screen.getByRole("heading", { name: "Müşteri" }).id
    );
    expect(screen.getByText("kartta")).toBeTruthy();
    expect(screen.getByTestId("inner").className).toBe("hd-card hd-card--flat");
    expect(screen.getByTestId("inner").hasAttribute("aria-labelledby")).toBe(
      false
    );
    expect(outer.querySelectorAll(".hd-card__head")).toHaveLength(1);
  });

  test("outside a card nothing says it is in one", () => {
    renderUi(<Probe />);
    expect(screen.getByText("zeminde")).toBeTruthy();
  });

  test("a table card holds its toolbar, the table edge to edge and its totals and foot", () => {
    renderUi(
      <TableCard
        title="Kalemler"
        toolbar={<button type="button">Kalem ekle</button>}
        totals={<dl>Genel toplam</dl>}
        footer="2 kalem"
        testId="lines"
      >
        <table aria-label="Kalemler" />
      </TableCard>
    );

    const card = screen.getByTestId("lines");
    expect(card.className).toBe("hd-card hd-card--table");
    expect(
      [...card.children].map((child) => child.className.split(" ")[0])
    ).toEqual([
      "hd-card__head",
      "hd-card__table",
      "hd-card__totals",
      "hd-card__footer",
    ]);
    expect(
      card.querySelector(".hd-card__table")?.hasAttribute("data-ui-flush")
    ).toBe(true);
    expect(
      within(card).getByRole("button", { name: "Kalem ekle" })
    ).toBeTruthy();
  });

  test("a filling table card gives its table the height the page leaves", () => {
    renderUi(
      <TableCard isFill testId="lines">
        <div />
      </TableCard>
    );
    expect(screen.getByTestId("lines").className).toBe(
      "hd-card hd-card--table hd-card--fill"
    );
  });

  test("a VirtualTable in a table card has one frame, and its foot is a band of it", () => {
    const css = readFileSync("lib/react/styles.css", "utf8");
    const rule = (selector: string): string => {
      const start = css.indexOf(`\n${selector} {`);
      expect(start).toBeGreaterThan(-1);
      return css.slice(start, css.indexOf("}", start));
    };
    expect(rule(".hd-card__table[data-ui-flush] > .hd-table")).toMatch(
      /border: 0;\s+border-radius: 0;/
    );
    expect(
      rule(".hd-card__table[data-ui-flush] > .hd-table > .hd-table__footer")
    ).toContain("padding: var(--app-rhythm) var(--hd-space-6);");
    // A foot with a ground of its own is a second block touching the table.
    expect(rule(".hd-table__footer")).not.toContain("background");
  });

  test("inside a card a table card is flat: its table keeps its own frame", () => {
    renderUi(
      <CardScope>
        <TableCard testId="lines">
          <table aria-label="Kalemler" />
        </TableCard>
      </CardScope>
    );

    const card = screen.getByTestId("lines");
    expect(card.className).toBe("hd-card hd-card--table hd-card--flat");
    expect([...card.children].map((child) => child.className)).toEqual([
      "hd-card__table",
    ]);
    expect(
      card.querySelector(".hd-card__table")?.hasAttribute("data-ui-flush")
    ).toBe(false);
  });
});

describe("RecordPage: card and print in sight", () => {
  const page = (extra: Partial<Parameters<typeof RecordPage>[0]> = {}) => (
    <RecordPage
      title="IE-1042 · 34 ABC 123"
      nextStep={{ label: "Tahsil et", onClick: vi.fn() }}
      actions={[
        { id: "order", label: "İş emrini aç", onSelect: vi.fn() },
        { id: "slip", label: "Teslim fişi yazdır", onSelect: vi.fn() },
        { id: "delete", label: "Sil", onSelect: vi.fn(), isDanger: true },
      ]}
      tabs={[
        { id: "summary", label: "Özet", content: <p>Özet içeriği</p> },
        {
          id: "lines",
          label: "Kalemler",
          frame: "cards",
          content: (
            <TableCard toolbar={<button type="button">Kalem ekle</button>}>
              <p>Kalem tablosu</p>
            </TableCard>
          ),
        },
        { id: "empty", label: "Geçmiş", content: null },
      ]}
      side={
        <TableCard testId="side-table">
          <p>Tutar</p>
        </TableCard>
      }
      {...extra}
    />
  );

  test("a tab's content sits in a card; the side is a card and flattens what is in it", () => {
    renderUi(page());

    const summary = screen.getByText("Özet içeriği");
    expect(cardOf(summary)?.className).toBe("hd-card");
    expect(screen.getByTestId("side-table").className).toContain(
      "hd-card--flat"
    );
  });

  test("a tab that brings its own cards is not wrapped again; an empty one draws no box", () => {
    renderUi(page());

    fireEvent.click(screen.getByRole("tab", { name: "Kalemler" }));
    const table = screen.getByText("Kalem tablosu");
    expect(cardOf(table)?.className).toBe("hd-card hd-card--table");
    expect(table.closest(".hd-record__main")?.children).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: "Geçmiş" }));
    expect(
      document.querySelector('[role="tabpanel"]:not([hidden]) .hd-record__main')
        ?.children
    ).toHaveLength(0);
  });

  test("print stands visible beside the next step, with the chosen secondary; the rest in the menu", () => {
    renderUi(
      page({
        secondaryActions: [
          { id: "call", label: "Müşteriyi ara", onSelect: vi.fn() },
        ],
      })
    );

    const head = screen.getByRole("heading", { level: 1 }).closest("header");
    const names = within(head as HTMLElement)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(names).toEqual([
      "Diğer işlemler",
      "Müşteriyi ara",
      "Teslim fişi yazdır",
      "Tahsil et",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Diğer işlemler" }));
    expect(
      within(screen.getByRole("menu"))
        .getAllByRole("menuitem")
        .map((item) => item.textContent)
    ).toEqual(["İş emrini aç", "Sil"]);
  });
});

describe("RecordPage in a low window", () => {
  test("its head and its tabs carry the names the narrower room is written for", () => {
    renderUi(
      <RecordPage
        title="IE-1042"
        tabs={[
          { id: "job", label: "İş", content: <p>İş içeriği</p> },
          { id: "facts", label: "Bilgiler", content: null },
        ]}
      />
    );
    expect(screen.getByRole("heading").closest("header")?.className).toContain(
      "hd-record__head"
    );
    expect(
      screen
        .getByText("İş içeriği")
        .closest(".hd-record__layout")
        ?.closest(".hd-record__tabs")
    ).not.toBeNull();
  });
});

describe("RecordPage with one tab", () => {
  test("draws no tab strip, only the tab's content in its card", () => {
    renderUi(
      <RecordPage
        title="SFT-34 · Emine Kılıç"
        tabs={[{ id: "summary", label: "Özet", content: <p>Fatura özeti</p> }]}
      />
    );

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(cardOf(screen.getByText("Fatura özeti"))?.className).toBe("hd-card");
  });
});

describe("ListPage: card and print in sight", () => {
  const list = (isEmpty: boolean) => (
    <ListPage
      title="Hatırlatmalar"
      search={{ value: "", onChange: vi.fn(), placeholder: "Ad ya da plaka" }}
      moreActions={[
        { id: "call-list", label: "Arama listesini yazdır", onSelect: vi.fn() },
        { id: "scan", label: "Listeyi yenile", onSelect: vi.fn() },
      ]}
      isEmpty={isEmpty}
      empty={{ title: "Hatırlatma yok." }}
    >
      <p>tablo</p>
    </ListPage>
  );

  test("the empty state and the table both sit in the list's card", () => {
    const { rerender } = renderUi(list(true));
    const body = screen.getByText("Hatırlatma yok.").closest(".hd-list__body");
    expect(body?.hasAttribute("data-ui-flush")).toBe(true);
    rerender(<main>{list(false)}</main>);
    expect(screen.getByText("tablo").closest(".hd-list__body")).toBeTruthy();
  });

  test("a print action stands beside ⋯ as a button; the menu keeps the rest", () => {
    const print = vi.fn();
    renderUi(
      <ListPage
        title="Hatırlatmalar"
        search={{ value: "", onChange: vi.fn(), placeholder: "Ad ya da plaka" }}
        moreActions={[
          { id: "call-list", label: "Arama listesini yazdır", onSelect: print },
          { id: "scan", label: "Listeyi yenile", onSelect: vi.fn() },
        ]}
        empty={{ title: "Hatırlatma yok." }}
      >
        <p>tablo</p>
      </ListPage>
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Arama listesini yazdır" })
    );
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Diğer işlemler" }));
    expect(
      within(screen.getByRole("menu"))
        .getAllByRole("menuitem")
        .map((item) => item.textContent)
    ).toEqual(["Listeyi yenile"]);
  });

  test("what is put in the list's card draws flat: a calendar is no card in a card (4.1.2)", () => {
    renderUi(
      <ListPage
        title="Atölye"
        search={{ value: "", onChange: vi.fn(), placeholder: "İş emri no" }}
        empty={{ title: "Yok" }}
      >
        <CalendarBoard
          label="Atölye planı"
          today="2026-12-09"
          date="2026-12-09"
          view="day"
          onDateChange={vi.fn()}
          onViewChange={vi.fn()}
          events={[]}
          resources={[{ id: "u1", label: "Ahmet Usta" }]}
          startTime="08:00"
          endTime="18:00"
          testId="plan"
        />
      </ListPage>
    );
    expect(screen.getByTestId("plan").className).toBe("hd-calendar-board");
    expect(screen.getByTestId("plan").parentElement?.className).toBe(
      "hd-list__body"
    );
  });

  test("with print alone there is no ⋯ menu", () => {
    renderUi(
      <ListPage
        title="Hatırlatmalar"
        search={{ value: "", onChange: vi.fn(), placeholder: "Ad ya da plaka" }}
        moreActions={[{ id: "print", label: "Yazdır", onSelect: vi.fn() }]}
        empty={{ title: "Hatırlatma yok." }}
      >
        <p>tablo</p>
      </ListPage>
    );

    expect(screen.getByRole("button", { name: "Yazdır" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Diğer işlemler" })).toBeNull();
  });
});

describe("HomePage rows name other records as links (4.3.1)", () => {
  test("the customer and the vehicle open their pages; the title opens the row's record", () => {
    const customer = vi.fn();
    const own = vi.fn();
    renderUi(
      <HomePage
        primaryAction={{ label: "Araç kabul", onClick: vi.fn() }}
        tiles={[]}
        nextUp={[
          {
            id: "1",
            title: "IE000038",
            meta: "2 saattir onay bekliyor",
            references: [
              { label: "Ahmet Kara", onOpen: customer },
              { label: "34 ABC 123", onOpen: customer },
            ],
            onOpen: own,
          },
        ]}
      />
    );
    const row = screen.getByRole("button", { name: "IE000038" }).closest("li");
    const line = row?.querySelector(".hd-home__row-meta");
    // 4.3.2: " · " is text between them, and the whole line is the cut line's tooltip.
    expect(line?.textContent).toBe(
      "Ahmet Kara · 34 ABC 123 · 2 saattir onay bekliyor"
    );
    expect(line?.getAttribute("title")).toBe(
      "Ahmet Kara · 34 ABC 123 · 2 saattir onay bekliyor"
    );
    fireEvent.click(screen.getByRole("button", { name: "Ahmet Kara" }));
    fireEvent.click(screen.getByRole("button", { name: "34 ABC 123" }));
    expect(customer).toHaveBeenCalledTimes(2);
    expect(own).not.toHaveBeenCalled();
  });

  test("references alone end without a separator; a line alone keeps its tooltip", () => {
    renderUi(
      <HomePage
        primaryAction={{ label: "Araç kabul", onClick: vi.fn() }}
        tiles={[]}
        nextUp={[
          {
            id: "1",
            title: "IE000038",
            references: [{ label: "Ahmet Kara", onOpen: vi.fn() }],
            onOpen: vi.fn(),
          },
          {
            id: "2",
            title: "IE000039",
            meta: "Parça bekliyor",
            onOpen: vi.fn(),
          },
        ]}
      />
    );
    const lines = document.querySelectorAll(".hd-home__row-meta");
    expect([...lines].map((line) => line.textContent)).toEqual([
      "Ahmet Kara",
      "Parça bekliyor",
    ]);
    expect(lines[1]?.getAttribute("title")).toBe("Parça bekliyor");
  });
});

describe("ReportsList: one card per subject", () => {
  test("each group is a card with its name inside; no reports is a card too", () => {
    const { rerender } = renderUi(
      <ReportsList
        groups={[
          {
            id: "sales",
            title: "Satış",
            reports: [
              {
                id: "r1",
                title: "Günlük satış",
                description: "Gün gün.",
                onOpen: vi.fn(),
              },
            ],
          },
        ]}
      />
    );

    const name = screen.getByRole("heading", { name: "Satış" });
    expect(cardOf(name)).toBe(name.parentElement);
    expect(cardOf(screen.getByText("Günlük satış"))).toBe(name.parentElement);
    rerender(
      <main>
        <ReportsList groups={[]} />
      </main>
    );
    expect(cardOf(screen.getByText("Henüz rapor yok."))?.className).toBe(
      "hd-card"
    );
  });
});

describe("CalendarBoard: one card", () => {
  const board = (
    <CalendarBoard
      label="Atölye planı"
      today="2026-12-09"
      date="2026-12-09"
      view="day"
      onDateChange={vi.fn()}
      onViewChange={vi.fn()}
      events={[]}
      resources={[{ id: "u1", label: "Ahmet Usta" }]}
      startTime="08:00"
      endTime="18:00"
      testId="plan"
    />
  );

  test("its bar and calendar are one card on the page, flat inside a card", () => {
    const { rerender } = renderUi(board);
    expect(screen.getByTestId("plan").className).toBe(
      "hd-calendar-board hd-card"
    );
    rerender(
      <main>
        <CardScope>{board}</CardScope>
      </main>
    );
    expect(screen.getByTestId("plan").className).toBe("hd-calendar-board");
  });
});
