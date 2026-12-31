import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useCallback, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { pageRequests } from "../../lib/index";
import {
  AppKitProvider,
  AppShell,
  askBeforeLosingWork,
  GuidedTourRunner,
  LeaveQuestion,
  ListPage,
  NavigationProvider,
  Page,
  RecordPage,
  UnsavedWorkGuard,
  useLanding,
  useNavigation,
  useOpenTabs,
  useRefusedRoutes,
  useSection,
  useShellNavigate,
  useTabState,
  useTabTitle,
} from "../../lib/react";
import type { TabsOptions } from "../../lib/react";
import type {
  InternalNavigation,
  Navigation,
} from "../../lib/react/navigation/navigation-context";
import { TabScope } from "../../lib/react/navigation/tabbed-navigation";

type Route = { view: string; id?: string | null; q?: string; section?: string };

const saves = vi.fn((): boolean | "goes" => true);
/** What a screen's own wait ends with, once the test lets it. */
let finish: () => void = () => undefined;
const lands = vi.fn();
beforeEach(() => {
  saves.mockReset().mockReturnValue(true);
  lands.mockReset();
});

const Form = ({ canSave = true }: { canSave?: boolean }): ReactElement => {
  const { navigate, route } = useNavigation<Route>();
  const land = useLanding<Route>();
  const [note, setNote] = useState("");
  const [isSaved, setSaved] = useState(false);
  return (
    <Page title={route.id == null ? "Yeni sipariş" : `Sipariş ${route.id}`}>
      <input
        aria-label="Not"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <LeaveQuestion
        isDirty={note !== "" && !isSaved}
        save={
          canSave
            ? async () => {
                const isOk = await Promise.resolve(saves());
                if (isOk === "goes") navigate({ view: "order", id: "9" });
                else if (isOk) {
                  setSaved(true);
                  land({ view: "order", id: "9" }, "replace");
                }
                return isOk !== false;
              }
            : undefined
        }
      />
      <button
        type="button"
        onClick={() => {
          finish = () => {
            land({ view: "order", id: "9" });
            setSaved(true);
            lands();
          };
        }}
      >
        Yavaş kaydet
      </button>
      <button type="button" onClick={() => navigate({ view: "customer" })}>
        Müşteriye git
      </button>
      <button type="button" onClick={() => navigate({ view: "form", q: "b" })}>
        Bu ekranda b
      </button>
    </Page>
  );
};

const Orders = (): ReactElement => {
  const { navigate } = useNavigation<Route>();
  const [section, setSection] = useSection<"open" | "delivered">("open");
  const [search, setSearch] = useTabState("search", "");
  return (
    <ListPage
      title="Siparişler"
      empty={{ title: "Sipariş yok" }}
      search={{ value: search, onChange: setSearch, placeholder: "Ara" }}
      tabs={{
        items: [
          { id: "open", label: "Açık" },
          { id: "delivered", label: "Teslim edilen" },
        ],
        activeId: section,
        onChange: (id) => setSection(id as "open" | "delivered"),
      }}
    >
      <p>{`bölüm ${section}`}</p>
      <button
        type="button"
        onClick={() => navigate({ view: "order", id: "1" })}
      >
        Sipariş 1 aç
      </button>
    </ListPage>
  );
};

const mounts = vi.fn();
const Order = (): ReactElement => {
  const { replace, route } = useNavigation<Route>();
  useTabTitle(route.id === "1" ? "Masa 4 · Ayşe" : null);
  useEffect(() => mounts(route.id), [route.id]);
  return (
    <RecordPage
      title={`Sipariş ${String(route.id)}`}
      error={route.id === "gone" ? "Bu kayıt silinmiş." : null}
      back={{ label: "Siparişler", onClick: vi.fn() }}
      reference="S-1"
      tabs={[
        {
          id: "a",
          label: "Bilgiler",
          content: (
            <button type="button" onClick={() => replace({ view: "orders" })}>
              Sil
            </button>
          ),
        },
      ]}
    />
  );
};

const Screen = (): ReactNode => {
  const { route } = useNavigation<Route>();
  switch (route.view) {
    case "orders":
      return <Orders />;
    case "order":
      return <Order />;
    case "form":
      return <Form />;
    case "unsavable":
      return <Form canSave={false} />;
    default:
      return <p>{`ekran ${route.view}`}</p>;
  }
};

const Outside = (): ReactElement => {
  const { navigate, replace, back } = useNavigation<Route>();
  const tabs = useOpenTabs<Route>();
  return (
    <div>
      <button type="button" onClick={() => navigate({ view: "form", q: "b" })}>
        Formu b ile aç
      </button>
      <button type="button" onClick={() => navigate({ view: "unsavable" })}>
        Kaydı olmayan
      </button>
      <button
        type="button"
        onClick={() => navigate({ view: "order", id: "gone" })}
      >
        Silinmişi aç
      </button>
      <button type="button" onClick={() => replace({ view: "customer" })}>
        Yerine müşteri
      </button>
      <button type="button" onClick={back}>
        Dışarıdan geri
      </button>
      <output>{`${String(tabs?.tabs.length)} sekme`}</output>
    </div>
  );
};

const ITEMS = ["today", "orders", "form", "customer"].map((view) => ({
  id: view,
  label:
    { today: "Bugün", orders: "Siparişler", form: "Sipariş al" }[view] ??
    "Müşteri",
  route: { view },
}));

const draw = (tabs: TabsOptions<Route> = {}) =>
  render(
    <AppKitProvider>
      <NavigationProvider<Route> initial={{ view: "today" }} tabs={tabs}>
        <AppShell<Route>
          brand={{ name: "Deneme" }}
          items={ITEMS}
          settings={{ id: "settings", route: { view: "settings" } }}
        >
          <Screen />
        </AppShell>
        <Outside />
      </NavigationProvider>
      <UnsavedWorkGuard />
    </AppKitProvider>
  );

const strip = () => screen.getByRole("navigation", { name: "Açık sekmeler" });
const names = (): (string | null)[] =>
  within(strip())
    .getAllByRole("button")
    .filter((button) => !button.hasAttribute("aria-label"))
    .map((button) => button.textContent);
const shown = (): string | null =>
  strip().querySelector('[aria-current="page"]')?.textContent ?? null;
const menu = (name: string): void => {
  fireEvent.click(
    within(
      screen.getAllByRole("navigation", { name: "Bölümler" })[0] as HTMLElement
    ).getByRole("link", { name })
  );
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const back = (): void => press("Geri");
const write = (text: string): void => {
  fireEvent.change(screen.getByRole("textbox", { name: "Not" }), {
    target: { value: text },
  });
};
const note = () => screen.getByRole("textbox", { name: "Not" });
const valueOf = (field: HTMLElement): string =>
  (field as HTMLInputElement).value;
/** jsdom has no layout: a tab behind the open one is `display: none`. */
const isSeen = (element: HTMLElement): boolean =>
  element.closest('[style*="display: none"]') === null;
const settle = () => act(async () => Promise.resolve());

describe("the strip", () => {
  test("a screen opens in a tab of its own, named by its page, and the menu goes back to it", () => {
    draw();
    expect(names()).toEqual(["Bugün"]);
    expect(within(strip()).queryByLabelText(/kapat/)).toBeNull();
    menu("Siparişler");
    press("Sipariş 1 aç");
    expect(names()).toEqual(["Bugün", "Siparişler", "Masa 4 · Ayşe"]);
    expect(shown()).toBe("Masa 4 · Ayşe");
    menu("Siparişler");
    press("Sipariş 1 aç");
    expect(names()).toHaveLength(3);
    fireEvent.click(within(strip()).getByRole("button", { name: "Bugün" }));
    expect(isSeen(screen.getByText("ekran today"))).toBe(true);
    expect(shown()).toBe("Bugün");
    // The one on view already: nothing happens.
    fireEvent.click(within(strip()).getByRole("button", { name: "Bugün" }));
    expect(shown()).toBe("Bugün");
  });

  test("a section the menu does not know is called by its page, Ayarlar by its name", () => {
    draw();
    fireEvent.click(screen.getByRole("link", { name: "Ayarlar" }));
    expect(shown()).toBe("Ayarlar");
    press("Yerine müşteri");
    expect(shown()).toBe("Müşteri");
    press("Kaydı olmayan");
    expect(shown()).toBe("Yeni sipariş");
  });

  test("the pointer's wheel runs along the tabs", () => {
    draw();
    const list = within(strip()).getByRole("list");
    fireEvent.wheel(list, { deltaY: 40 });
    fireEvent.wheel(list, { deltaX: 5, deltaY: 40 });
    expect(list.scrollLeft).toBe(40);
  });

  test("only the open tab's own buttons stand in the top bar", () => {
    draw();
    menu("Siparişler");
    press("Sipariş 1 aç");
    expect(document.querySelectorAll(".hd-shell-bar__crumb")).toHaveLength(1);
    menu("Bugün");
    expect(document.querySelectorAll(".hd-shell-bar__crumb")).toHaveLength(0);
  });
});

describe("what is left as it was", () => {
  test("a half-written form waits behind another tab and nobody asks", () => {
    draw();
    menu("Sipariş al");
    note().focus();
    write("yarım");
    menu("Siparişler");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Not" })).toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();
    menu("Sipariş al");
    expect(valueOf(note())).toBe("yarım");
    // A new record is opened once, and the focus is where it was left.
    expect(names()).toEqual(
      ["Bugün", "Siparişler", "Yeni sipariş"].toSorted(
        (a, b) => names().indexOf(a) - names().indexOf(b)
      )
    );
    expect(document.activeElement).toBe(note());
  });

  test("a screen reads again when it comes back", () => {
    draw();
    menu("Siparişler");
    press("Sipariş 1 aç");
    mounts.mockClear();
    menu("Bugün");
    expect(mounts).not.toHaveBeenCalled();
    back();
    expect(mounts).toHaveBeenCalledWith("1");
  });

  test("Teslim edilen → Borç → Back is Teslim edilen", () => {
    draw();
    menu("Siparişler");
    fireEvent.click(screen.getByText("Teslim edilen"));
    expect(isSeen(screen.getByText("bölüm delivered"))).toBe(true);
    menu("Müşteri");
    back();
    expect(isSeen(screen.getByText("bölüm delivered"))).toBe(true);
    back();
    expect(shown()).toBe("Bugün");
    expect(
      screen.getByRole("button", { name: "Geri" }).hasAttribute("disabled")
    ).toBe(true);
  });

  test("over the limit a tab is drawn anew with its search; one written in is kept", () => {
    draw({ limit: 1 });
    menu("Siparişler");
    fireEvent.change(screen.getByPlaceholderText("Ara"), {
      target: { value: "kahve" },
    });
    menu("Sipariş al");
    write("yarım");
    menu("Müşteri");
    menu("Siparişler");
    expect(valueOf(screen.getByPlaceholderText("Ara"))).toBe("kahve");
    menu("Sipariş al");
    expect(valueOf(note())).toBe("yarım");
  });
});

describe("closing", () => {
  const closeTab = (name: string): void => press(`${name} sekmesini kapat`);

  test("goes back to the one looked at before", () => {
    draw();
    menu("Siparişler");
    menu("Müşteri");
    const button = screen.getByRole("button", {
      name: "Müşteri sekmesini kapat",
    });
    button.focus();
    fireEvent.click(button);
    expect(shown()).toBe("Siparişler");
    expect(document.activeElement).toBe(
      within(strip()).getByRole("button", { name: "Siparişler" })
    );
    closeTab("Bugün");
    expect(names()).toEqual(["Siparişler"]);
  });

  test("asks about what is typed in it, on view first; staying keeps it", async () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    menu("Siparişler");
    closeTab("Yeni sipariş");
    expect(shown()).toBe("Yeni sipariş");
    const dialog = screen.getByRole("dialog");
    expect(
      isSeen(within(dialog).getByRole("button", { name: "Kaydet ve kapat" }))
    ).toBe(true);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Ekranda kal" })
    );
    await settle();
    expect(valueOf(note())).toBe("yarım");
    closeTab("Yeni sipariş");
    press("Sil ve kapat");
    await settle();
    expect(names()).toEqual(["Bugün", "Siparişler"]);
    expect(shown()).toBe("Siparişler");
  });

  test("saves and closes; a refused save keeps it", async () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    saves.mockReturnValueOnce(false);
    closeTab("Yeni sipariş");
    press("Kaydet ve kapat");
    await settle();
    expect(valueOf(note())).toBe("yarım");
    closeTab("Yeni sipariş");
    press("Kaydet ve kapat");
    await settle();
    await settle();
    expect(names()).toEqual(["Bugün"]);
  });

  test("where a save would go is not gone to when its tab closes", async () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    saves.mockReturnValueOnce("goes");
    closeTab("Yeni sipariş");
    press("Kaydet ve kapat");
    await settle();
    await settle();
    expect(names()).toEqual(["Bugün"]);
  });

  test("the window's own question brings the written tab on view", () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    menu("Bugün");
    const leave = vi.fn();
    act(() => askBeforeLosingWork(leave));
    expect(shown()).toBe("Yeni sipariş");
    expect(leave).not.toHaveBeenCalled();
  });

  test("a record that is gone offers to close its tab", () => {
    draw();
    press("Silinmişi aç");
    expect(isSeen(screen.getByText("Bu kayıt silinmiş."))).toBe(true);
    press("Sekmeyi kapat");
    expect(names()).toEqual(["Bugün"]);
  });

  test("a deleted record goes back to its open list", () => {
    draw();
    menu("Siparişler");
    press("Sipariş 1 aç");
    press("Sil");
    expect(names()).toEqual(["Bugün", "Siparişler"]);
    expect(shown()).toBe("Siparişler");
  });
});

describe("another screen in the same tab", () => {
  test("the menu's other form over a written one asks, and draws it anew", async () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    menu("Bugün");
    press("Formu b ile aç");
    expect(shown()).toBe("Yeni sipariş");
    press("Sil ve çık");
    await settle();
    expect(valueOf(note())).toBe("");
    expect(names()).toEqual(["Bugün", "Yeni sipariş"]);
  });

  test("the screen's own guard asks; leaving drops what was typed", () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    press("Bu ekranda b");
    press("Ekranda kal");
    expect(valueOf(note())).toBe("yarım");
    press("Bu ekranda b");
    press("Sil ve çık");
    expect(valueOf(note())).toBe("");
  });

  test("the screen's save goes first, and a refused one stays", async () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    press("Bu ekranda b");
    saves.mockReturnValueOnce(false);
    press("Kaydet ve çık");
    await settle();
    expect(valueOf(note())).toBe("yarım");
  });

  test("a save that goes on by itself comes before where the user was going", async () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    press("Bu ekranda b");
    saves.mockReturnValueOnce("goes");
    press("Kaydet ve çık");
    await settle();
    await settle();
    expect(names()).toEqual(["Bugün", "Sipariş 9", "Yeni sipariş"]);
    expect(valueOf(note())).toBe("");
  });

  test("the focus in a tab's part of the top bar is not its screen's", () => {
    draw();
    menu("Siparişler");
    press("Sipariş 1 aç");
    act(() =>
      document.querySelector<HTMLElement>(".hd-shell-bar__crumb-link")?.focus()
    );
    menu("Bugün");
    (document.activeElement as HTMLElement | null)?.blur();
    back();
    expect(document.activeElement).toBe(document.body);
  });

  test("a written form that opens another screen stays; an empty one marked a form makes room", () => {
    draw({ isForm: ({ view }) => view === "form" });
    menu("Sipariş al");
    write("yarım");
    press("Müşteriye git");
    expect(names()).toEqual(["Bugün", "Yeni sipariş", "Müşteri"]);
    back();
    write("");
    press("Müşteriye git");
    expect(names()).toEqual(["Bugün", "Müşteri"]);
  });

  test("a save that ends behind another tab changes its own tab and moves nobody", () => {
    draw();
    menu("Sipariş al");
    write("yarım");
    press("Yavaş kaydet");
    menu("Bugün");
    act(() => finish());
    expect(lands).toHaveBeenCalled();
    expect(shown()).toBe("Bugün");
    expect(names()).toHaveLength(2);
    fireEvent.click(within(strip()).getAllByRole("button")[2] as HTMLElement);
    expect(shown()).toBe("Sipariş 9");
  });
});

describe("the moves themselves", () => {
  type Moves = Navigation<Route> & Pick<InternalNavigation, "proceedAfter">;
  let inTab: Record<string, Moves> = {};
  /** What a notice's button of each screen does. */
  let onPress: Record<string, (route: Route) => void> = {};
  let shell: Moves;
  let refuses = false;
  const View = (): ReactElement => {
    const moves = useNavigation<Route>() as Moves;
    const view = moves.route.view;
    const open = useShellNavigate<Route>();
    useEffect(() => {
      inTab[view] = moves;
      onPress[view] = open;
    }, [moves, open, view]);
    return <p>{view}</p>;
  };
  const Shell = (): ReactElement => {
    const moves = useNavigation<Route>() as Moves;
    useRefusedRoutes<Route>(useCallback(() => refuses, []));
    const open = useOpenTabs<Route>();
    useEffect(() => {
      shell = moves;
    });
    return (
      <>
        <output>{open?.tabs.map(({ route }) => route.view).join(" ")}</output>
        {open?.tabs.map((tab) => (
          <TabScope key={tab.id} tab={tab}>
            <View />
          </TabScope>
        ))}
      </>
    );
  };
  const tabs = (): string | null =>
    document.querySelector("output")?.textContent ?? null;
  const drawMoves = (): void => {
    inTab = {};
    onPress = {};
    refuses = false;
    render(
      <NavigationProvider<Route> initial={{ view: "today" }} tabs={{}}>
        <Shell />
      </NavigationProvider>
    );
  };
  const go = (move: () => void): void => act(move);

  test("a place already on view, and one refused, are no move", () => {
    drawMoves();
    go(() => shell.navigate({ view: "today" }));
    expect(shell.canGoBack).toBe(false);
    refuses = true;
    go(() => shell.navigate({ view: "orders" }));
    expect(tabs()).toBe("today");
  });

  test("an answer with nothing asked does nothing", () => {
    drawMoves();
    const save = vi.fn(() => Promise.resolve(true));
    go(() => {
      shell.proceed();
      shell.proceedAfter(save);
    });
    expect(save).not.toHaveBeenCalled();
    expect(tabs()).toBe("today");
  });

  test("a screen whose tab is closed moves nobody", () => {
    drawMoves();
    go(() => shell.navigate({ view: "orders" }));
    const gone = inTab["orders"] as Moves;
    go(() => gone.replace({ view: "today" }));
    expect(tabs()).toBe("today");
    go(() => gone.replace({ view: "customer" }));
    expect(tabs()).toBe("today");
  });

  test("the button of a notice opens its screen, its own tab closed or behind another", () => {
    drawMoves();
    go(() => shell.navigate({ view: "orders" }));
    const pressLater = onPress["orders"] as (route: Route) => void;
    go(() => shell.navigate({ view: "today" }));
    go(() => pressLater({ view: "customer" }));
    expect(tabs()).toBe("today orders customer");
    expect(shell.route).toEqual({ view: "customer" });
    // The deleted record's tab went back to its list; "Geri al" opens the record again.
    go(() => shell.replace({ view: "today" }));
    go(() => (inTab["orders"] as Moves).replace({ view: "today" }));
    expect(tabs()).toBe("today");
    go(() => pressLater({ view: "orders" }));
    expect(tabs()).toBe("today orders");
    expect(shell.route).toEqual({ view: "orders" });
  });

  test("without tabs it is the navigation's own move", () => {
    let route: Route | null = null;
    const Alone = (): ReactElement => {
      const open = useShellNavigate<Route>();
      const navigation = useNavigation<Route>();
      useEffect(() => {
        route = navigation.route;
      });
      return (
        <button type="button" onClick={() => open({ view: "order", id: "3" })}>
          Kaydı aç
        </button>
      );
    };
    render(
      <NavigationProvider<Route> initial={{ view: "today" }}>
        <Alone />
      </NavigationProvider>
    );
    press("Kaydı aç");
    expect(route).toEqual({ view: "order", id: "3" });
  });

  test("while a save runs Back waits; a guard that goes takes its question with it", async () => {
    drawMoves();
    let isDirty = false;
    let remove = (): void => undefined;
    go(() => {
      remove = shell.addBlocker(() => isDirty);
    });
    // A guard with nothing to keep lets the screen go on.
    go(() => shell.navigate({ view: "orders" }));
    go(() => inTab["orders"]?.navigate({ view: "orders", q: "a" }));
    expect(shell.route.q).toBe("a");
    isDirty = true;
    go(() => inTab["orders"]?.navigate({ view: "orders", q: "b" }));
    expect(shell.pending).not.toBeNull();
    let saved: (isSaved: boolean) => void = () => undefined;
    go(() => shell.proceedAfter(() => new Promise((done) => (saved = done))));
    go(() => shell.back());
    expect(shell.route.q).toBe("a");
    await act(async () => {
      saved(false);
      await Promise.resolve();
    });
    go(() => inTab["orders"]?.navigate({ view: "orders", q: "b" }));
    expect(shell.pending).not.toBeNull();
    go(() => remove());
    expect(shell.pending).toBeNull();
  });
});

// Guard (8.34): the last line of a work order was being written by the very press that closed its
// tab, and "Yazdıklarınız kaydedilmedi" was asked about it.
describe("a save under way", () => {
  const saving = () => {
    let answer: () => void = () => undefined;
    void pageRequests.track(
      new Promise<void>((resolve) => {
        answer = resolve;
      })
    );
    return async (): Promise<void> => {
      await act(async () => answer());
    };
  };
  const asked = () => screen.queryByRole("button", { name: "Ekranda kal" });
  const closeForm = (): void =>
    void fireEvent.click(
      within(strip()).getByRole("button", { name: /Yeni sipariş.*kapat/iu })
    );

  test("is waited for before a tab closes: written, nothing is asked", async () => {
    draw();
    menu("Sipariş al");
    write("masa 4");
    const answer = saving();
    closeForm();
    expect(asked()).toBeNull();
    expect(names()).toContain("Yeni sipariş");
    write("");
    await answer();
    await waitFor(() => expect(names()).not.toContain("Yeni sipariş"));
    expect(asked()).toBeNull();
  });

  test("that leaves something unsaved is asked about after it", async () => {
    draw();
    menu("Sipariş al");
    write("masa 4");
    const answer = saving();
    closeForm();
    await answer();
    await waitFor(() => expect(asked()).not.toBeNull());
    press("Ekranda kal");
    expect(valueOf(note())).toBe("masa 4");
  });

  test("goes before another screen in the same tab, and where it leads is not gone past", async () => {
    draw();
    menu("Sipariş al");
    write("masa 4");
    const answer = saving();
    press("Bu ekranda b");
    expect(asked()).toBeNull();
    write("");
    await answer();
    await waitFor(() => expect(valueOf(note())).toBe(""));
    expect(asked()).toBeNull();
  });
});

describe("the rules of the tabs", () => {
  test("are the ones given last, not the ones of the first drawing", () => {
    const Frame = ({
      tabs,
    }: {
      tabs?: TabsOptions<Route> | undefined;
    }): ReactElement => (
      <AppKitProvider>
        <NavigationProvider<Route> initial={{ view: "today" }} tabs={tabs}>
          <AppShell<Route>
            brand={{ name: "Deneme" }}
            items={ITEMS}
            settings={{ id: "settings", route: { view: "settings" } }}
          >
            <Screen />
          </AppShell>
        </NavigationProvider>
      </AppKitProvider>
    );
    const { rerender } = render(<Frame tabs={{}} />);
    rerender(<Frame tabs={{ identity: () => "one" }} />);
    menu("Siparişler");
    expect(names()).toHaveLength(1);
    // The tabs stay when their rules are taken away: what is typed in them would go.
    rerender(<Frame />);
    menu("Sipariş al");
    expect(names()).toHaveLength(2);
  });
});

describe("a guided tour over the tabs", () => {
  const steps = [
    { id: "orders", target: null, title: "Siparişler", content: "Liste." },
    { id: "form", target: null, title: "Sipariş al", content: "Form." },
  ].map((step) => ({ ...step, route: { view: step.id } }));
  const Toured = (): ReactElement => {
    const { navigate } = useNavigation<Route>();
    const [isOn, setOn] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOn(true)}>
          Turu başlat
        </button>
        <GuidedTourRunner<Route>
          tour={isOn ? { id: "general", title: "Tur", steps } : null}
          onNavigate={navigate}
          onClose={() => setOn(false)}
        />
      </>
    );
  };
  const drawTour = () =>
    render(
      <AppKitProvider>
        <NavigationProvider<Route> initial={{ view: "today" }} tabs={{}}>
          <AppShell<Route>
            brand={{ name: "Deneme" }}
            items={ITEMS}
            settings={{ id: "settings", route: { view: "settings" } }}
          >
            <Screen />
          </AppShell>
          <Toured />
        </NavigationProvider>
        <UnsavedWorkGuard />
      </AppKitProvider>
    );

  test("shows a page on its first section, not the one it was left at", () => {
    drawTour();
    menu("Siparişler");
    fireEvent.click(screen.getByRole("tab", { name: "Teslim edilen" }));
    expect(screen.getByText("bölüm delivered")).toBeTruthy();
    menu("Bugün");
    press("Turu başlat");
    expect(screen.getByText("bölüm open")).toBeTruthy();
  });

  test("leaves what is half written in a tab as it is", () => {
    drawTour();
    menu("Sipariş al");
    write("yarım");
    menu("Bugün");
    press("Turu başlat");
    press("İleri");
    expect(shown()).toBe("Yeni sipariş");
    expect(
      screen.getByRole<HTMLInputElement>("textbox", { name: "Not" }).value
    ).toBe("yarım");
  });
});
