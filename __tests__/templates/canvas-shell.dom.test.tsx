import { act, fireEvent, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  AppShell,
  ContextualTip,
  HelpPanel,
  HomePage,
  ListPage,
  NavigationProvider,
  RecordPage,
  ReportsList,
  SettingsPage,
  ShellBar,
  StartChecklist,
  TrialNotice,
  Wizard,
} from "../../lib/react";
import { renderUi } from "../react-screens/ui";

type Route = { view: string };

/** A page inside the shell, as a program draws it (2.0: the page fills the top bar). */
const inShell = (page: ReactNode, footer?: ReactNode): ReactElement => (
  <AppKitProvider>
    <NavigationProvider<Route> initial={{ view: "home" }}>
      <AppShell<Route>
        brand={{ name: "Oto Servis", company: "Yıldız Oto" }}
        items={[{ id: "home", label: "Ana sayfa", route: { view: "home" } }]}
        search={<input aria-label="Ara" />}
        footer={footer}
        toasts={false}
      >
        {page}
      </AppShell>
    </NavigationProvider>
  </AppKitProvider>
);

const bar = (): HTMLElement =>
  document.querySelector(".hd-shell-bar") as HTMLElement;
const barEnd = (): HTMLElement =>
  document.querySelector(".hd-shell-bar__end") as HTMLElement;

describe("ShellBar in AppShell", () => {
  test("the brand names the company; a title hides the search, leaving gives it back", () => {
    const { rerender } = renderUi(inShell(<ShellBar title="Raporlar" />));

    expect(screen.getByText("Yıldız Oto")).toBeTruthy();
    expect(bar().getAttribute("data-mode")).toBe("title");
    expect(
      within(bar()).getByRole("heading", { level: 1, name: "Raporlar" })
    ).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Ara" })).toBeNull();

    rerender(
      inShell(<ShellBar actions={<button type="button">Ekle</button>} />)
    );
    expect(bar().getAttribute("data-mode")).toBe("search");
    expect(screen.getByRole("textbox", { name: "Ara" })).toBeTruthy();
    expect(within(barEnd()).getByRole("button", { name: "Ekle" })).toBeTruthy();

    rerender(inShell(<p>boş</p>));
    expect(barEnd().childElementCount).toBe(0);
  });

  test("outside a shell it draws nothing", () => {
    const { container } = renderUi(<ShellBar title="Yalnız" />);

    expect(container.innerHTML).toBe("");
  });
});

describe("TrialNotice", () => {
  test("says the days left and opens the subscription", () => {
    const subscribe = vi.fn();
    renderUi(
      inShell(
        <p>sayfa</p>,
        <TrialNotice daysLeft={6} onSubscribe={subscribe} />
      )
    );

    expect(document.querySelector(".hd-trial")?.textContent).toBe(
      "Deneme sürümü: 6 gün kaldıAbone ol"
    );
    fireEvent.click(screen.getByRole("button", { name: "Abone ol" }));
    expect(subscribe).toHaveBeenCalledTimes(1);
  });
  test("6.0 (S4): keeps Abone ol while a purchase is awaited", () => {
    const subscribe = vi.fn();
    const cancel = vi.fn();
    renderUi(
      inShell(
        <p>sayfa</p>,
        <TrialNotice
          daysLeft={3}
          onSubscribe={subscribe}
          pending={{ onCancel: cancel }}
        />
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Abone ol" }));
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe("the templates in the shell", () => {
  test("HomePage puts its primary in the bar; rows have their own action; the aside sits beside", () => {
    const spy = vi.fn();
    renderUi(
      inShell(
        <HomePage
          primaryAction={{ label: "Araç kabul", onClick: spy }}
          tiles={[]}
          nextUp={[
            {
              id: "a",
              title: "34 ABC 123",
              status: { label: "Bekliyor", tone: "warning" },
              onOpen: spy,
              action: { label: "Teslim et", onClick: spy },
            },
          ]}
          aside={<p>Kenar özeti</p>}
        />
      )
    );

    fireEvent.click(
      within(barEnd()).getByRole("button", { name: "Araç kabul" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Teslim et" }));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[data-has-aside]")?.textContent).toContain(
      "Kenar özeti"
    );
  });

  test("ListPage puts its primary in the bar and frames the table with its footer", () => {
    const spy = vi.fn();
    const list = (footer?: {
      count: ReactNode;
      hint?: ReactNode;
    }): ReactElement => (
      <ListPage
        title="İş emirleri"
        primaryAction={{ label: "Yeni iş emri", onClick: spy }}
        search={{ value: "", onChange: spy, placeholder: "Plaka ara" }}
        empty={{ title: "İş emri yok" }}
        footer={footer}
      >
        <p>tablo</p>
      </ListPage>
    );
    const { rerender } = renderUi(
      inShell(list({ count: "42 kayıt", hint: "Satıra tıklayın" }))
    );

    fireEvent.click(
      within(barEnd()).getByRole("button", { name: "Yeni iş emri" })
    );
    expect(spy).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-ui-flush]")).not.toBeNull();
    expect(document.querySelector(".hd-list__footer")?.textContent).toBe(
      "42 kayıtSatıra tıklayın"
    );

    rerender(inShell(list({ count: "42 kayıt" })));
    expect(document.querySelector(".hd-list__footer")?.textContent).toBe(
      "42 kayıt"
    );
  });

  test("ListPage without a primary leaves the bar's end empty", () => {
    renderUi(
      inShell(
        <ListPage
          title="Kayıtlar"
          search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
          empty={{ title: "Yok" }}
        >
          <p>tablo</p>
        </ListPage>
      )
    );

    expect(barEnd().childElementCount).toBe(0);
  });

  test("ReportsList and SettingsPage name the page in the bar; a section says what it is for", () => {
    const { rerender } = renderUi(inShell(<ReportsList groups={[]} />));

    expect(
      within(bar()).getByRole("heading", { name: "Raporlar" })
    ).toBeTruthy();
    rerender(inShell(<ReportsList title="Dökümler" groups={[]} />));
    expect(
      within(bar()).getByRole("heading", { name: "Dökümler" })
    ).toBeTruthy();

    rerender(
      inShell(
        <SettingsPage<"company">
          sections={[
            {
              id: "company",
              label: "Firma",
              description: "Belgelerde görünen bilgiler.",
              content: <p>alanlar</p>,
            },
          ]}
          current="company"
          onSelect={vi.fn()}
        />
      )
    );
    expect(
      within(bar()).getByRole("heading", { name: "Ayarlar" })
    ).toBeTruthy();
    expect(screen.getByText("Belgelerde görünen bilgiler.")).toBeTruthy();
    rerender(
      inShell(
        <SettingsPage<"company">
          title="Seçenekler"
          sections={[]}
          current="company"
          onSelect={vi.fn()}
        />
      )
    );
    expect(
      within(bar()).getByRole("heading", { name: "Seçenekler" })
    ).toBeTruthy();
  });
});

const steps = [
  { id: "a", label: "Araç", render: () => <input aria-label="Plaka" /> },
  { id: "b", label: "Şikâyet", render: () => <p>şikâyet</p> },
];

describe("Wizard", () => {
  test("in the shell its job and Vazgeç fill the bar; a done step jumps back; the foot names the next step", () => {
    const cancel = vi.fn();
    renderUi(
      inShell(
        <Wizard
          title="Araç kabul"
          steps={steps}
          onFinish={vi.fn()}
          onCancel={cancel}
        />
      )
    );

    expect(
      within(bar()).getByRole("heading", { name: "Araç kabul" })
    ).toBeTruthy();
    expect(screen.getByText("Sonraki adım: Şikâyet")).toBeTruthy();
    fireEvent.click(within(barEnd()).getByRole("button", { name: "Vazgeç" }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test("outside a shell Vazgeç opens the foot; Geri waits while a step is checked", async () => {
    let release: (value: string | null) => void = () => undefined;
    const Host = (): ReactElement => {
      const [index, setIndex] = useState(1);
      return (
        <Wizard
          title="İçe aktar"
          stepIndex={index}
          onStepChange={setIndex}
          steps={[
            steps[0] as (typeof steps)[number],
            {
              ...(steps[1] as (typeof steps)[number]),
              validate: () =>
                new Promise<string | null>((resolve) => {
                  release = resolve;
                }),
            },
          ]}
          onFinish={vi.fn()}
          onCancel={vi.fn()}
        />
      );
    };
    renderUi(
      <AppKitProvider>
        <Host />
      </AppKitProvider>
    );

    const foot = document.querySelector(".hd-wizard__start") as HTMLElement;
    expect(within(foot).getByRole("button", { name: "Vazgeç" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "İçe aktar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bitir" }));
    await act(async () => undefined);
    fireEvent.click(within(foot).getByRole("button", { name: "Geri" }));
    expect(
      document.querySelector('[aria-current="step"]')?.textContent
    ).toContain("Şikâyet");
    act(() => release("Şikâyet eksik."));
    expect(await screen.findByText("Şikâyet eksik.")).toBeTruthy();
    fireEvent.click(within(foot).getByRole("button", { name: "Geri" }));
    expect(
      document.querySelector('[aria-current="step"]')?.textContent
    ).toContain("Araç");
  });
});

describe("first-run cards", () => {
  test("the tip has its own title and a second way on; help ends with support; the checklist notes and starts", () => {
    const spy = vi.fn();
    renderUi(
      <AppKitProvider>
        <ContextualTip
          title="Kısayol"
          action={{ label: "Tüm kısayollar", onClick: spy }}
          onDismiss={spy}
        >
          ⌘K ile arayın.
        </ContextualTip>
        <ContextualTip onDismiss={spy}>Varsayılan başlık.</ContextualTip>
        <StartChecklist
          title="Hoş geldiniz"
          note="2 dakika"
          onDismiss={spy}
          items={[
            { id: "a", label: "Firma bilgileri", isDone: false, onSelect: spy },
          ]}
        />
        <HelpPanel<Route>
          isOpen
          onClose={spy}
          topics={[]}
          support={<p>Destek: 0850</p>}
        />
      </AppKitProvider>
    );

    expect(screen.getByText("Kısayol")).toBeTruthy();
    expect(screen.getByText("İpucu")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tüm kısayollar" }));
    expect(screen.getByText("0 / 1 tamamlandı · 2 dakika")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Başla" }));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Destek: 0850")).toBeTruthy();
  });
});

describe("2.1 findings (W2's reference screens)", () => {
  const css = readFileSync("lib/react/styles.css", "utf8");
  const rule = (selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
  };

  test("the wizard's step count takes its step's colour; the strip draws no edge", () => {
    expect(rule(".hd-wizard__count")).toContain("color: inherit");
    expect(css).not.toMatch(/\.hd-wizard__steps \{[^}]*border-inline-end/);
  });

  test("a report's name leads: its sentence is the small size", () => {
    expect(rule(".hd-reports__name")).toContain("var(--hd-type-title-5-size)");
    expect(rule(".hd-reports__description")).toContain(
      "var(--hd-type-small-size)"
    );
  });

  test("the first run's skip lines up with the sentence above it", () => {
    expect(rule(".hd-first-run__skip")).toContain(
      "margin-inline-start: calc(-1 * var(--hd-space-3))"
    );
  });

  test("settings fill the screen; choosing a section scrolls only its pane, never the window", () => {
    // 3.1: the pane's height (ui 4.3.2's shell is the window); no viewport arithmetic, which
    // left out the top bar's border and made the window scroll by a pixel.
    expect(rule(".hd-tpl--settings")).toContain("height: 100%");
    expect(rule(".hd-app-shell__screen")).toContain("height: 100%");
    expect(readFileSync("lib/react/styles.css", "utf8")).not.toMatch(
      /100dvh|100vh/u
    );
    const windowScroll = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);
    const scroll = vi.fn();
    const Page = (): ReactElement => {
      const [current, setCurrent] = useState<"a" | "b">("a");
      return (
        <div
          data-testid="pane"
          style={{ overflowY: "auto" }}
          ref={(node) => {
            if (node !== null) node.scrollTo = scroll as never;
          }}
        >
          <SettingsPage<"a" | "b">
            sections={[
              { id: "a", label: "Firma", content: <p>a</p> },
              { id: "b", label: "Yedek", content: <p>b</p> },
            ]}
            current={current}
            onSelect={setCurrent}
          />
        </div>
      );
    };
    const { unmount } = renderUi(
      <AppKitProvider>
        <Page />
      </AppKitProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Yedek" }));
    expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(windowScroll).not.toHaveBeenCalled();
    unmount();

    // Without a scrolling pane nothing scrolls at all.
    renderUi(
      <AppKitProvider>
        <SettingsPage<"a" | "b">
          sections={[
            { id: "a", label: "Firma", content: <p>a</p> },
            { id: "b", label: "Yedek", content: <p>b</p> },
          ]}
          current="a"
          onSelect={vi.fn()}
        />
      </AppKitProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Yedek" }));
    expect(windowScroll).not.toHaveBeenCalled();
    windowScroll.mockRestore();
  });

  // One rule (the canvas, every artboard): the page's name is in the top bar only where the bar
  // has no search (Ayarlar, Raporlar, a wizard); where it has the search (Bugün, the lists) the
  // name is the body's h1, and a record puts its crumb before the search. A page has one h1.
  test.each([
    [
      "HomePage",
      <HomePage
        key="h"
        primaryAction={{ label: "Araç kabul", onClick: vi.fn() }}
        tiles={[]}
        nextUp={[]}
      />,
      "search",
    ],
    [
      "ListPage",
      <ListPage
        key="l"
        title="İş emirleri"
        search={{ value: "", onChange: vi.fn(), placeholder: "Bu listede ara" }}
        empty={{ title: "Yok" }}
      >
        <p>tablo</p>
      </ListPage>,
      "search",
    ],
    [
      "RecordPage",
      <RecordPage
        key="r"
        title="34 ABC 123"
        back={{ label: "İş emirleri", onClick: vi.fn() }}
        tabs={[{ id: "s", label: "Özet", content: <p>özet</p> }]}
      />,
      "crumb",
    ],
    [
      "SettingsPage",
      <SettingsPage<"a">
        key="s"
        sections={[{ id: "a", label: "Firma", content: <p>a</p> }]}
        current="a"
        onSelect={vi.fn()}
      />,
      "title",
    ],
    ["ReportsList", <ReportsList key="p" groups={[]} />, "title"],
    [
      "Wizard",
      <Wizard key="w" title="Araç kabul" steps={steps} onFinish={vi.fn()} />,
      "title",
    ],
  ] as const)(
    "%s: the name in the bar or the body, never both; one h1",
    (_name, page, mode) => {
      renderUi(inShell(page));

      expect(bar().getAttribute("data-mode")).toBe(mode);
      const start = [
        screen.queryByRole("textbox", { name: "Ara" }) !== null,
        bar().querySelector(".hd-shell-bar__title") !== null,
        bar().querySelector(".hd-shell-bar__crumb") !== null,
      ].filter(Boolean);
      // A record's crumb leads to its list and the search stays beside it (Kayıt).
      expect(start).toHaveLength(mode === "crumb" ? 2 : 1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    }
  );
});
