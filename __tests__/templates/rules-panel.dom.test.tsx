import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  ListPage,
  NavigationProvider,
  ReadOnlyProvider,
  RulesPanel,
  SETTINGS_SECTION_IDS,
  SettingsPage,
  useNavigation,
} from "../../lib/react";
import type { SettingsPageSection } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "../react-screens/ui";

const rules = (isDirty: boolean, onSave = vi.fn()): ReactElement => (
  <RulesPanel
    nothingToSave="Değişiklik yok."
    sections={[
      {
        id: "hours",
        label: "Çalışma saatleri",
        description: "Takvimin açık saatleri.",
        content: <input aria-label="Açılış" />,
        onSave,
        isDirty,
      },
      { id: "late", label: "Gecikme", content: <p>7 gün</p> },
    ]}
  />
);

const press = (name: string): void => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const LEAVE = "Sil ve çık";
const isAsked = (): boolean =>
  screen.queryByRole("button", { name: LEAVE }) !== null;

describe("RulesPanel (8.0)", () => {
  test("should draw each group of rules as a card with its own save", async () => {
    const save = vi.fn();
    const { rerender } = renderUi(<main>{rules(true, save)}</main>);
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((at) => at.textContent)
    ).toEqual(["Çalışma saatleri", "Gecikme"]);
    expect(screen.getAllByRole("button", { name: "Kaydet" })).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Açılış" }), {
      key: "Enter",
    });
    press("Kaydet");
    expect(save).toHaveBeenCalledTimes(2);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<main>{rules(false, save)}</main>);
    expect(
      screen
        .getByRole("button", { name: "Kaydet" })
        .getAttribute("aria-disabled")
    ).toBe("true");
  });
});

type Route = { view: string; tab?: string };

/** A list page whose "Kurallar" tab is in the route or beside it. */
const Program = ({
  isDirty,
  moves = "state",
}: {
  isDirty: boolean;
  moves?: "state" | "navigate";
}): ReactElement => {
  const navigation = useNavigation<Route>();
  const [own, setOwn] = useState("rules");
  const tab = moves === "state" ? own : (navigation.route.tab ?? "rules");
  if (navigation.route.view !== "list") return <p>{navigation.route.view}</p>;
  return (
    <>
      <button
        type="button"
        onClick={() => navigation.navigate({ view: "elsewhere" })}
      >
        Menü
      </button>
      <ListPage
        title="Takvim"
        tabs={{
          items: [
            { id: "all", label: "Tümü", count: 3 },
            { id: "rules", label: "Kurallar" },
          ],
          activeId: tab,
          onChange: (id) =>
            moves === "state"
              ? setOwn(id)
              : navigation.navigate({ view: "list", tab: id }),
        }}
        search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
        onOpenFilter={vi.fn()}
        footer={{ count: "3 randevu" }}
        empty={{ title: "Randevu yok" }}
        panel={tab === "rules" ? rules(isDirty) : undefined}
      >
        <p>randevular</p>
      </ListPage>
    </>
  );
};

const show = (props: Parameters<typeof Program>[0]): void => {
  renderUi(
    <NavigationProvider<Route> initial={{ view: "list" }}>
      <Program {...props} />
    </NavigationProvider>
  );
};

describe("ListPage panel (8.0)", () => {
  test("should keep the title and the tabs and draw the panel alone", () => {
    show({ isDirty: false });
    expect(screen.getByRole("heading", { name: "Takvim" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Kurallar" }).textContent).toBe(
      "Kurallar"
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Süz" })).toBeNull();
    expect(screen.queryByText("3 randevu")).toBeNull();
    expect(screen.queryByText("randevular")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Tümü/u }));
    expect(isAsked()).toBe(false);
    expect(screen.getByText("randevular")).toBeTruthy();
    expect(screen.getByRole("searchbox")).toBeTruthy();
  });

  test.each(["state", "navigate"] as const)(
    "should ask once before another tab drops unsaved rules (%s)",
    (moves) => {
      show({ isDirty: true, moves });
      fireEvent.click(screen.getByRole("tab", { name: "Kurallar" }));
      expect(isAsked()).toBe(false);
      fireEvent.click(screen.getByRole("tab", { name: /Tümü/u }));
      press("Ekranda kal");
      expect(screen.getByText("Gecikme")).toBeTruthy();
      expect(isAsked()).toBe(false);
      fireEvent.click(screen.getByRole("tab", { name: /Tümü/u }));
      press(LEAVE);
      expect(screen.getByText("randevular")).toBeTruthy();
      expect(isAsked()).toBe(false);
    }
  );

  test("should ask before the menu leaves unsaved rules", () => {
    show({ isDirty: true });
    press("Menü");
    press("Ekranda kal");
    expect(screen.getByText("Gecikme")).toBeTruthy();
    press("Menü");
    press(LEAVE);
    expect(screen.getByText("elsewhere")).toBeTruthy();
  });

  test("should draw nothing for an empty list without a sentence", () => {
    renderUi(
      <ListPage title="Takvim" panel={undefined} isEmpty>
        <p>randevular</p>
      </ListPage>
    );
    expect(screen.queryByText("randevular")).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("Kaydet ve çık from the rules", () => {
  type Saved = "done" | "refused";
  /** Two groups of rules, each changed; `late` answers as told. */
  const Rules = ({
    late,
    onSaved,
    hasSave = true,
  }: {
    late: Saved;
    onSaved: (id: string) => void;
    hasSave?: boolean;
  }): ReactElement => {
    const navigation = useNavigation<Route>();
    const [dirty, setDirty] = useState(["hours", "late"]);
    const [tab, setTab] = useState("rules");
    const [isWrong, setWrong] = useState(false);
    const saved = (id: string): void => {
      onSaved(id);
      setDirty((all) => all.filter((each) => each !== id));
    };
    if (navigation.route.view !== "list") return <p>elsewhere</p>;
    return (
      <>
        <button onClick={() => navigation.navigate({ view: "elsewhere" })}>
          Menü
        </button>
        <ListPage
          title="Takvim"
          tabs={{
            items: [
              { id: "all", label: "Tümü" },
              { id: "rules", label: "Kurallar" },
            ],
            activeId: tab,
            onChange: setTab,
          }}
          panel={
            tab === "rules" ? (
              <RulesPanel
                sections={[
                  {
                    id: "hours",
                    label: "Çalışma saatleri",
                    content: null,
                    onSave: () => saved("hours"),
                    isDirty: dirty.includes("hours"),
                  },
                  {
                    id: "late",
                    label: "Gecikme",
                    content: <input aria-label="Gün" aria-invalid={isWrong} />,
                    ...(hasSave
                      ? {
                          onSave: async () => {
                            await Promise.resolve();
                            if (late === "done") saved("late");
                            else setWrong(true);
                          },
                        }
                      : {}),
                    isDirty: dirty.includes("late"),
                  },
                ]}
              />
            ) : undefined
          }
        >
          <p>randevular</p>
        </ListPage>
      </>
    );
  };
  const open = (
    props: Omit<Parameters<typeof Rules>[0], "onSaved">,
    readOnly: string | null = null
  ): string[] => {
    const all: string[] = [];
    renderUi(
      <ReadOnlyProvider
        notice={
          readOnly === null ? null : { message: readOnly, tooltip: readOnly }
        }
      >
        <NavigationProvider<Route> initial={{ view: "list" }}>
          <Rules {...props} onSaved={(id) => all.push(id)} />
        </NavigationProvider>
      </ReadOnlyProvider>
    );
    return all;
  };
  const SAVE = "Kaydet ve çık";

  test.each([
    ["the menu", () => press("Menü"), "elsewhere"],
    [
      "another tab",
      () => fireEvent.click(screen.getByRole("tab", { name: "Tümü" })),
      "randevular",
    ],
  ])(
    "should save every changed group and go on to %s",
    async (_, move, text) => {
      const all = open({ late: "done" });
      move();
      press(SAVE);
      // `act` would hold back what is drawn while the save waits for it; `findBy` does not.
      expect(await screen.findByText(text, {}, { timeout: 4000 })).toBeTruthy();
      expect(all).toEqual(["hours", "late"]);
    }
  );

  test("should stay when a group is not saved, on its wrong field", async () => {
    open({ late: "refused" });
    fireEvent.click(screen.getByRole("tab", { name: "Tümü" }));
    press(SAVE);
    await waitFor(
      () => expect(document.activeElement).toBe(screen.getByLabelText("Gün")),
      { timeout: 4000 }
    );
    expect(screen.queryByText("randevular")).toBeNull();
  });

  test("should offer no save when a changed group has none", () => {
    open({ late: "done", hasSave: false });
    press("Menü");
    expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
    press("Ekranda kal");
    fireEvent.click(screen.getByRole("tab", { name: "Tümü" }));
    expect(screen.getByRole("button", { name: LEAVE })).toBeTruthy();
    expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
  });

  test("should offer no save while the program is read-only", () => {
    open({ late: "done" }, "Lisans bitti.");
    press("Menü");
    expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
  });
});

describe("Ayarlar's closed list (8.0)", () => {
  const page = (sections: readonly SettingsPageSection[]): ReactElement => (
    <SettingsPage sections={sections} current="company" onSelect={vi.fn()} />
  );
  const names = (): (string | null)[] =>
    within(screen.getByRole("navigation"))
      .getAllByRole("button")
      .map((button) => button.textContent);

  test("should name and order the sections itself", () => {
    renderUi(
      page(
        [...SETTINGS_SECTION_IDS].reverse().map((id) => ({ id, content: id }))
      )
    );
    expect(names()).toEqual([
      "Firma",
      "Mesaj metinleri",
      "Belge serileri",
      "Belge seçenekleri",
      "Cihazlar",
      "Görünüm",
      "İçe ve dışa aktarma",
      "Yedekleme",
      "Örnek veri",
      "Lisans",
    ]);
  });

  test("should let only the company's section be renamed", () => {
    renderUi(
      page([
        { id: "company", label: "Kurum bilgisi", content: "a" },
        // @ts-expect-error app-kit writes the other names
        { id: "backup", label: "Yedekler", content: "b" },
      ])
    );
    expect(names()).toEqual(["Kurum bilgisi", "Yedekleme"]);
  });

  test("should refuse a section outside the list", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      // @ts-expect-error a rule has its place in the page it is about
      renderUi(page([{ id: "hours", content: "Çalışma saatleri" }]))
    ).toThrow(/"hours" is not a section of Ayarlar/u);
    vi.restoreAllMocks();
  });

  test("should ask before the menu leaves unsaved settings", () => {
    const Settings = (): ReactElement => {
      const { route, navigate } = useNavigation<Route>();
      return route.view === "settings" ? (
        <>
          <button type="button" onClick={() => navigate({ view: "clients" })}>
            Menü
          </button>
          {page([
            { id: "company", content: "a", isDirty: true, onSave: vi.fn() },
          ])}
        </>
      ) : (
        <p>{route.view}</p>
      );
    };
    renderUi(
      <NavigationProvider<Route> initial={{ view: "settings" }}>
        <Settings />
      </NavigationProvider>
    );
    press("Menü");
    expect(screen.queryByText("clients")).toBeNull();
    press(LEAVE);
    expect(screen.getByText("clients")).toBeTruthy();
  });
});
