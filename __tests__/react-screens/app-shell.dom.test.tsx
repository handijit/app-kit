import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { Cart } from "react-bootstrap-icons";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  AppShell,
  LeaveQuestion,
  NavigationProvider,
  useNavigation,
} from "../../lib/react";
import type { AppShellProps, ShellNavGroup } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

type Route = { view: string };

const GROUPS: ShellNavGroup<Route>[] = [
  {
    id: "work",
    items: [
      {
        id: "sales",
        label: "Satış",
        route: { view: "sales" },
        icon: <Cart />,
        tourId: "nav-sales",
        badge: 3,
      },
      {
        id: "stock",
        label: "Stok",
        route: { view: "stock" },
        matches: ["product"],
      },
    ],
  },
  {
    id: "admin",
    label: "Yönetim",
    items: [
      {
        id: "secret",
        label: "Gizli",
        route: { view: "secret" },
        isHidden: true,
      },
      { id: "settings", label: "Ayarlar", route: { view: "settings" } },
    ],
  },
];

const RouteProbe = (): ReactElement => {
  const { route, navigate } = useNavigation<Route>();
  return (
    <div>
      <p data-testid="route">{route.view}</p>
      <button type="button" onClick={() => navigate({ view: "product" })}>
        Ürüne git
      </button>
    </div>
  );
};

type ShellOptions = Partial<Omit<AppShellProps<Route>, "children">> & {
  initial?: Route;
  content?: ReactNode;
};

const shell = ({
  initial = { view: "sales" },
  content,
  ...props
}: ShellOptions = {}): ReactElement => (
  <NavigationProvider<Route> initial={initial}>
    <AppShell<Route> brand={{ name: "Stok Takip" }} groups={GROUPS} {...props}>
      <RouteProbe />
      {content}
    </AppShell>
  </NavigationProvider>
);

const routeView = (): string =>
  screen.getByTestId("route").textContent as string;

const link = (name: string): HTMLElement => screen.getByRole("link", { name });

const toastRegion = (): HTMLElement =>
  screen.getByRole("region", { name: "Bildirimler" });

/** Presses a key on the window (or on `target`); true when the shell took it. */
const press = (
  init: KeyboardEventInit,
  target: Element | Window = window
): boolean => {
  let wasTaken = false;
  act(() => {
    wasTaken = !fireEvent.keyDown(target, init);
  });
  return wasTaken;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AppShell", () => {
  test("should draw the brand, the visible sections and the current section's title", () => {
    renderUi(shell({ brand: { name: "Stok Takip", mark: <svg /> } }));
    const brand = document.querySelector(".hd-app-shell__brand") as Element;
    expect(brand.textContent).toBe("Stok Takip");
    expect(
      brand.querySelector(".hd-app-shell__mark")?.getAttribute("aria-hidden")
    ).toBe("true");

    const nav = screen.getByRole("navigation", { name: "Bölümler" });
    const names = within(nav)
      .getAllByRole("link")
      .map((item) => item.getAttribute("href"));
    expect(names).toEqual(["#sales", "#stock", "#settings"]);
    expect(within(nav).queryByText("Gizli")).toBeNull();
    expect(within(nav).getByText("Yönetim").textContent).toBe("Yönetim");

    const sales = link("Satış, 3 bekleyen");
    expect(sales.getAttribute("aria-current")).toBe("page");
    expect(sales.getAttribute("data-tour")).toBe("nav-sales");
    expect(link("Stok").getAttribute("aria-current")).toBeNull();
    expect(link("Stok").getAttribute("data-tour")).toBeNull();
    // 2.0 (the approved canvas): the top bar names no section; the page's own title does.
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  test("should mark a name that does not fit its line, again once the fonts are there", async () => {
    const width = vi
      .spyOn(Element.prototype, "scrollWidth", "get")
      .mockReturnValue(0);
    let ready = (): void => undefined;
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: new Promise<void>((resolve) => (ready = resolve)) },
    });
    const isLong = (): boolean | undefined =>
      document.querySelector(".hd-app-shell__brand")?.hasAttribute("data-long");
    const { unmount } = renderUi(
      shell({ brand: { name: "Veteriner Kliniği" } })
    );
    expect(isLong()).toBe(false);
    width.mockReturnValue(200);
    await act(async () => {
      ready();
      await Promise.resolve();
    });
    expect(isLong()).toBe(true);
    // Fonts that come after the shell is gone change nothing.
    let late = (): void => undefined;
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: new Promise<void>((resolve) => (late = resolve)) },
    });
    unmount();
    const second = renderUi(shell({ brand: { name: "Oto Servis" } }));
    second.unmount();
    late();
    await Promise.resolve();
    expect(isLong()).toBeUndefined();
    Reflect.deleteProperty(document, "fonts");
    width.mockRestore();
  });

  test("should draw the logo in the mark's place when the brand has one", () => {
    renderUi(
      shell({
        brand: {
          name: "Stok Takip",
          logo: <svg className="logo" />,
          mark: "ST",
        },
      })
    );
    const brand = document.querySelector(".hd-app-shell__brand") as Element;
    expect(brand.textContent).toBe("Stok Takip");
    expect(brand.querySelector(".hd-app-shell__mark")).toBeNull();
    const logo = brand.querySelector(".hd-app-shell__logo") as Element;
    expect(logo.getAttribute("aria-hidden")).toBe("true");
    expect(logo.querySelector("svg.logo")).not.toBeNull();
  });

  test("should leave the mark out when the brand has none", () => {
    renderUi(shell());
    expect(document.querySelector(".hd-app-shell__mark")).toBeNull();
    expect(document.querySelector(".hd-app-shell__logo")).toBeNull();
  });

  test("should mark no section when none is current", () => {
    renderUi(shell({ initial: { view: "elsewhere" } }));
    expect(document.querySelector('[aria-current="page"]')).toBeNull();
  });

  test("should prefer the program's own title", () => {
    renderUi(shell({ title: "Satış faturası" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Satış faturası"
    );
  });

  test("should mark the section whose matches hold the route as current", () => {
    renderUi(shell());
    fireEvent.click(screen.getByRole("button", { name: "Ürüne git" }));
    expect(routeView()).toBe("product");
    expect(link("Stok").getAttribute("aria-current")).toBe("page");
  });

  test("should move the program's stack on a section click instead of following the link", () => {
    renderUi(shell());
    const followed = fireEvent.click(link("Ayarlar"));
    expect(followed).toBe(false);
    expect(routeView()).toBe("settings");
    expect(link("Ayarlar").getAttribute("aria-current")).toBe("page");
    expect(window.location.hash).toBe("");
  });

  test.each([
    ["⌘1", { key: "1", metaKey: true }, "sales"],
    ["Ctrl+2", { key: "2", ctrlKey: true }, "stock"],
    // The hidden section takes no number: the third visible one is Settings.
    ["⌘3", { key: "3", metaKey: true }, "settings"],
  ])("should open the section %s numbers", (_, init, view) => {
    renderUi(shell({ initial: { view: "elsewhere" } }));
    expect(press(init)).toBe(true);
    expect(routeView()).toBe(view);
  });

  test.each([
    ["a number past the sections", { key: "4", metaKey: true }],
    ["⌘0", { key: "0", metaKey: true }],
    ["a digit without the modifier", { key: "1" }],
    ["⌘⇧1", { key: "1", metaKey: true, shiftKey: true }],
    ["⌘⌥1", { key: "1", metaKey: true, altKey: true }],
  ])("should leave %s alone", (_, init) => {
    renderUi(shell({ initial: { view: "elsewhere" } }));
    expect(press(init)).toBe(false);
    expect(routeView()).toBe("elsewhere");
  });

  test.each([
    ["Alt+←", { key: "ArrowLeft", altKey: true }],
    ["⌘[", { key: "[", metaKey: true }],
  ])("should go back on %s", (_, init) => {
    renderUi(shell());
    fireEvent.click(link("Stok"));
    expect(routeView()).toBe("stock");
    expect(press(init)).toBe(true);
    expect(routeView()).toBe("sales");
  });

  test.each([
    ["Ctrl+Alt+←", { key: "ArrowLeft", altKey: true, ctrlKey: true }],
    ["⌘⌥←", { key: "ArrowLeft", altKey: true, metaKey: true }],
    ["a plain ←", { key: "ArrowLeft" }],
    ["Ctrl+[", { key: "[", ctrlKey: true }],
    ["⌘⌥[", { key: "[", metaKey: true, altKey: true }],
  ])("should not go back on %s", (_, init) => {
    renderUi(shell());
    fireEvent.click(link("Stok"));
    expect(press(init)).toBe(false);
    expect(routeView()).toBe("stock");
  });

  test.each([
    ["a text field", () => document.createElement("input"), false],
    ["a text area", () => document.createElement("textarea"), false],
    ["a select", () => document.createElement("select"), false],
    [
      "an editable element",
      () => {
        const element = document.createElement("div");
        Object.defineProperty(element, "isContentEditable", { value: true });
        return element;
      },
      false,
    ],
    [
      "a checkbox",
      () => {
        const element = document.createElement("input");
        element.type = "checkbox";
        return element;
      },
      true,
    ],
    ["a plain element", () => document.createElement("div"), true],
  ])(
    "should go back on Alt+← in %s only when it is no text field",
    (_, make, goesBack) => {
      renderUi(shell());
      fireEvent.click(link("Stok"));
      const target = make();
      document.body.append(target);
      expect(press({ key: "ArrowLeft", altKey: true }, target)).toBe(goesBack);
      expect(routeView()).toBe(goesBack ? "sales" : "stock");
      target.remove();
    }
  );

  test("should still go back on ⌘[ in a text field", () => {
    renderUi(shell());
    fireEvent.click(link("Stok"));
    const field = document.createElement("input");
    document.body.append(field);
    expect(press({ key: "[", metaKey: true }, field)).toBe(true);
    expect(routeView()).toBe("sales");
    field.remove();
  });

  test("should run the program's own keys, matched without case", () => {
    const open = vi.fn();
    const report = vi.fn();
    const special = vi.fn();
    renderUi(
      shell({
        shortcuts: [
          { key: "o", mod: true, run: open },
          { key: "F8", run: report },
          { key: "N", shift: true, alt: true, run: special },
        ],
      })
    );
    expect(press({ key: "O", ctrlKey: true })).toBe(true);
    expect(press({ key: "o", metaKey: true })).toBe(true);
    expect(open).toHaveBeenCalledTimes(2);
    expect(press({ key: "F8" })).toBe(true);
    expect(report).toHaveBeenCalledTimes(1);
    expect(press({ key: "n", shiftKey: true, altKey: true })).toBe(true);
    expect(special).toHaveBeenCalledTimes(1);

    // A modifier too many or too few is another key.
    expect(press({ key: "o" })).toBe(false);
    expect(press({ key: "F8", ctrlKey: true })).toBe(false);
    expect(press({ key: "F8", shiftKey: true })).toBe(false);
    expect(press({ key: "F8", altKey: true })).toBe(false);
    expect(press({ key: "x" })).toBe(false);
    expect(open).toHaveBeenCalledTimes(2);
    expect(report).toHaveBeenCalledTimes(1);
    expect(special).toHaveBeenCalledTimes(1);
  });

  test("should run the latest keys and sections after a new render", () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = renderUi(shell({ shortcuts: [{ key: "F2", run: first }] }));
    view.rerender(
      shell({
        shortcuts: [{ key: "F2", run: second }],
        groups: [
          {
            id: "only",
            items: [
              { id: "report", label: "Rapor", route: { view: "report" } },
            ],
          },
        ],
      })
    );
    press({ key: "F2" });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    press({ key: "1", metaKey: true });
    expect(routeView()).toBe("report");
  });

  test("should yield every key to a listener that took it first", () => {
    const run = vi.fn();
    renderUi(
      shell({
        initial: { view: "elsewhere" },
        shortcuts: [{ key: "F2", run }],
        content: (
          <button type="button" onKeyDown={(event) => event.preventDefault()}>
            Alan
          </button>
        ),
      })
    );
    const taker = screen.getByRole("button", { name: "Alan" });
    press({ key: "1", metaKey: true }, taker);
    press({ key: "F2" }, taker);
    expect(routeView()).toBe("elsewhere");
    expect(run).not.toHaveBeenCalled();
  });

  test("should yield every key to an open dialog", () => {
    const run = vi.fn();
    renderUi(
      shell({
        initial: { view: "elsewhere" },
        shortcuts: [{ key: "F2", run }],
        content: <div role="dialog" aria-modal="true" aria-label="Tur" />,
      })
    );
    expect(press({ key: "1", metaKey: true })).toBe(false);
    expect(press({ key: "ArrowLeft", altKey: true })).toBe(false);
    expect(press({ key: "F2" })).toBe(false);
    expect(routeView()).toBe("elsewhere");
    expect(run).not.toHaveBeenCalled();
  });

  test("should stop listening once it is gone", () => {
    const run = vi.fn();
    const view = renderUi(shell({ shortcuts: [{ key: "F2", run }] }));
    view.unmount();
    expect(press({ key: "F2" })).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  test("should draw the command button with the platform's key", () => {
    const onOpenCommands = vi.fn();
    renderUi(shell({ onOpenCommands, commandsTourId: "commands" }));
    const button = screen.getByRole("button", { name: "Komutlar" });
    expect(button.getAttribute("data-tour")).toBe("commands");
    expect(button.querySelector("kbd")?.textContent).toBe("Ctrl+Shift+P");
    fireEvent.click(button);
    expect(onOpenCommands).toHaveBeenCalledTimes(1);
  });

  test("should write ⇧⌘P on a Mac", () => {
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Electron",
    });
    renderUi(shell({ onOpenCommands: () => undefined }));
    expect(
      screen.getByRole("button", { name: "Komutlar" }).querySelector("kbd")
        ?.textContent
    ).toBe("⇧⌘P");
  });

  test("should write Ctrl+Shift+P where there is no navigator", () => {
    vi.stubGlobal("navigator", undefined);
    renderUi(shell({ onOpenCommands: () => undefined }));
    expect(
      screen.getByRole("button", { name: "Komutlar" }).querySelector("kbd")
        ?.textContent
    ).toBe("Ctrl+Shift+P");
  });

  test("should show the program's own palette key", () => {
    renderUi(shell({ onOpenCommands: () => undefined, commandsHotkey: "F1" }));
    expect(
      screen.getByRole("button", { name: "Komutlar" }).querySelector("kbd")
        ?.textContent
    ).toBe("F1");
  });

  test("should draw no command button without a palette", () => {
    renderUi(shell());
    expect(screen.queryByRole("button", { name: "Komutlar" })).toBeNull();
    // Only the place a page's `ShellBar` fills (2.0), empty.
    expect(document.querySelector(".hd-app-shell__actions")?.textContent).toBe(
      ""
    );
  });

  test("should draw the search, the actions and the banner over the screen", () => {
    renderUi(
      shell({
        search: <input aria-label="Ara" />,
        actions: <button type="button">Güncelle</button>,
        banner: <div data-testid="banner">Salt okunur</div>,
      })
    );
    expect(screen.getByRole("textbox", { name: "Ara" }).tagName).toBe("INPUT");
    expect(
      screen
        .getByRole("button", { name: "Güncelle" })
        .closest(".hd-app-shell__actions")
    ).not.toBeNull();
    const screenBox = document.querySelector(".hd-app-shell__screen");
    expect(screenBox?.firstElementChild).toBe(screen.getByTestId("banner"));
    expect(screenBox?.closest("main")).not.toBeNull();
  });

  test("should leave the sidebar's foot empty without a footer or a user", () => {
    renderUi(shell());
    expect(document.querySelector(".hd-app-shell__foot")).toBeNull();
  });

  test.each([
    ["a footer", { footer: <p>Kontrol listesi</p> }, "Kontrol listesi"],
    ["a user", { user: <p>Ayşe</p> }, "Ayşe"],
  ])("should draw %s alone in the sidebar's foot", (_, props, text) => {
    renderUi(shell(props));
    const foot = document.querySelector(".hd-app-shell__foot");
    expect(foot?.textContent).toBe(text);
  });

  test("should draw the full sidebar without a collapse toggle (2.3, the canvas)", () => {
    const onSidebarCollapsedChange = vi.fn();
    renderUi(shell({ isSidebarCollapsed: true, onSidebarCollapsedChange }));

    expect(
      screen.queryByRole("button", { name: "Kenar çubuğunu daralt" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Kenar çubuğunu genişlet" })
    ).toBeNull();
    expect(onSidebarCollapsedChange).not.toHaveBeenCalled();
  });

  test("should keep a middle click on a section in the window", () => {
    renderUi(shell());
    const link = screen.getByRole("link", { name: /Stok/ });
    const event = new MouseEvent("auxclick", {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(routeView()).toBe("sales");
  });

  test("should keep the notices at the bottom end, clear of the sidebar", () => {
    renderUi(shell());
    const hub = toastRegion();
    expect(hub.style.getPropertyValue("--ui-toast-inset-start")).toBe(
      "var(--app-sidebar-width, 0px)"
    );
    expect(hub.style.getPropertyValue("--ui-toast-inset-bottom")).toBe("");
    expect(hub.className).toContain("bottom");
  });

  test("should place the notices where the program asks, with its inset", () => {
    renderUi(
      shell({
        toasts: { placement: "top-start", inset: { inlineStart: "8px" } },
      })
    );
    const hub = toastRegion();
    expect(hub.className).toContain("top");
    expect(hub.style.getPropertyValue("--ui-toast-inset-start")).toBe("8px");
  });

  test("should draw no notices when the program keeps its own", () => {
    renderUi(shell({ toasts: false }));
    expect(screen.queryByRole("region", { name: "Bildirimler" })).toBeNull();
  });

  test("should pass axe in both themes, expanded and with every part", async () => {
    renderUi(
      shell({
        brand: { name: "Stok Takip", mark: <svg /> },
        onOpenCommands: () => undefined,
        search: <input aria-label="Ara" />,
        banner: <div role="status">Salt okunur</div>,
        footer: <p>Kontrol listesi</p>,
        user: <p>Ayşe</p>,
      })
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should pass axe in both themes, collapsed and bare", async () => {
    renderUi(shell({ isSidebarCollapsed: true, initial: { view: "x" } }));
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("AppShell over a screen with unsaved changes", () => {
  type Place = { view: string; id?: number; tab?: string };
  /** One component for every place, as Ayarlar and a page's tabs are: nothing keys it anew. */
  const Draft = (): ReactElement => {
    const { navigate, route } = useNavigation<Place>();
    const [name, setName] = useState("");
    return (
      <>
        <p data-testid="place">{JSON.stringify(route)}</p>
        <input
          aria-label="Ad"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {(
          [
            ["Aynı kayıt", { view: "stock", id: 1, tab: "prices" }],
            ["Başka kayıt", { view: "stock", id: 2, tab: "prices" }],
            ["Başka sekme", { view: "stock", id: 1, tab: "moves" }],
          ] as const
        ).map(([label, place]) => (
          <button key={label} type="button" onClick={() => navigate(place)}>
            {label}
          </button>
        ))}
        <LeaveQuestion isDirty={name !== ""} />
      </>
    );
  };
  const Shell = (): ReactElement => {
    const { navigate } = useNavigation<Place>();
    return (
      <AppShell<Place>
        brand={{ name: "Stok Takip" }}
        groups={GROUPS}
        shortcuts={[{ key: "F2", run: () => navigate({ view: "stock" }) }]}
      >
        <Draft />
      </AppShell>
    );
  };
  const typedAt = (initial: Place): void => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    renderUi(
      <NavigationProvider<Place> initial={initial}>
        <Shell />
      </NavigationProvider>
    );
    fireEvent.change(screen.getByLabelText("Ad"), {
      target: { value: "Vida" },
    });
  };
  const typed = (): string =>
    (screen.getByLabelText("Ad") as HTMLInputElement).value;
  const isAsked = (): boolean =>
    screen.queryByRole("button", { name: "Kaydetmeden devam et" }) !== null;

  test("should ask nothing for the place that is open, and keep what is typed", () => {
    typedAt({ view: "stock" });
    fireEvent.click(link("Stok"));
    expect(isAsked()).toBe(false);
    press({ key: "F2" });
    expect(isAsked()).toBe(false);
    expect(typed()).toBe("Vida");
  });

  test("should ask nothing for the open record on its open tab", () => {
    typedAt({ view: "stock", id: 1, tab: "prices" });
    fireEvent.click(screen.getByText("Aynı kayıt"));
    expect(isAsked()).toBe(false);
    expect(typed()).toBe("Vida");
  });

  test.each([
    ["another section", () => link("Satış, 3 bekleyen"), { view: "sales" }],
    ["the record's own list", () => link("Stok"), { view: "stock" }],
    [
      "another record",
      () => screen.getByText("Başka kayıt"),
      { view: "stock", id: 2, tab: "prices" },
    ],
    [
      "another tab",
      () => screen.getByText("Başka sekme"),
      { view: "stock", id: 1, tab: "moves" },
    ],
  ])(
    "should ask once for %s, and drop what is typed on the answer",
    (_, way, place) => {
      typedAt({ view: "stock", id: 1, tab: "prices" });
      fireEvent.click(way());
      expect(isAsked()).toBe(true);
      expect(typed()).toBe("Vida");
      fireEvent.click(
        screen.getByRole("button", { name: "Kaydetmeden devam et" })
      );
      expect(isAsked()).toBe(false);
      expect(screen.getByTestId("place").textContent).toBe(
        JSON.stringify(place)
      );
      expect(typed()).toBe("");
      // Nothing is left to ask about.
      fireEvent.click(link("Ayarlar"));
      expect(isAsked()).toBe(false);
    }
  );
});
