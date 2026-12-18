import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  syncTheme: vi.fn(() => () => undefined),
  state: { value: { status: "expired" } as unknown },
  cancelPurchase: vi.fn(async (): Promise<unknown> => undefined),
  manage: vi.fn(async (): Promise<boolean> => true),
}));
vi.mock("@handijitcom/electron/renderer", () => ({
  syncTheme: mocks.syncTheme,
}));
vi.mock("@handijitcom/electron/update-ui", () => ({
  UpdateGate: ({ children }: { children: ReactNode }) => <>{children}</>,
  UpdateBanner: () => <p>update banner</p>,
}));
vi.mock("@handijitcom/subscription", () => ({
  readOnlyNoticeOf: (state: { status?: string } | null) =>
    state?.status === "expired"
      ? { message: "Deneme bitti.", tooltip: "Abone olun." }
      : null,
}));
vi.mock("@handijitcom/program-identity/react", () => ({
  ProgramLogo: ({ label }: { label: string }) => <span>{label}</span>,
}));
vi.mock("@handijitcom/subscription/react", () => ({
  SubscriptionGate: ({
    children,
    onSignIn,
  }: {
    children: ReactNode;
    onSignIn: () => void;
  }) => (
    <>
      <button type="button" onClick={onSignIn}>
        Tarayıcıda giriş yap
      </button>
      {children}
    </>
  ),
  AddonsScreen: ({ keys }: { keys?: object }) => (
    <p data-testid="addons">eklentiler {Object.keys(keys ?? {}).join(",")}</p>
  ),
  SubscriptionActions: ({ onSignIn }: { onSignIn: () => void }) => (
    <button type="button" onClick={onSignIn}>
      Giriş yap
    </button>
  ),
  SubscriptionStatus: ({ isEmbedded }: { isEmbedded?: boolean }) => (
    <p>status {String(isEmbedded)}</p>
  ),
  subscriptionClient: {
    cancelPurchase: mocks.cancelPurchase,
    manage: mocks.manage,
  },
  useSubscription: () => mocks.state.value,
}));

import {
  ProgramFrame,
  SUBSCRIPTION_SECTION,
  SubscriptionSettings,
} from "../../lib/program-react";
import {
  SettingsPage,
  SettingsTargetProvider,
  useSettingsTarget,
} from "../../lib/react";

const opened = vi.fn();

type Route = { view: string };

const bridge = () => ({
  invoke: vi.fn(async (channel: string) =>
    channel === "program:seen" ? [] : undefined
  ),
});

const items = [
  { id: "today", label: "Bugün", route: { view: "today" } },
  { id: "orders", label: "Siparişler", route: { view: "orders" } },
] as const;

describe("ProgramFrame", () => {
  test("should draw the program's frame and the current screen, and follow the theme", async () => {
    const desktop = bridge();
    render(
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        settings={{ id: "settings", route: { view: "settings" } }}
        search={<input aria-label="Ara" />}
        subscribeRoute={{ view: "settings" }}
        help={[
          {
            id: "a",
            title: "Sipariş açmak",
            summary: "Dört adım.",
            body: <p>Gövde</p>,
            screens: ["orders"],
            route: { view: "orders" },
          },
        ]}
        helpScreenOf={(route) =>
          route.view === "today" ? undefined : route.view
        }
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    expect(screen.getByTestId("screen").textContent).toBe("today");
    expect(screen.getByText("Han Dijit Referans logosu")).toBeTruthy();
    expect(screen.getByText("update banner")).toBeTruthy();
    expect(mocks.syncTheme).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Giriş yap" }));
    expect(desktop.invoke).toHaveBeenCalledWith("auth:sign-in");
    // The first start's sign-in (D41) goes through the same channel.
    desktop.invoke.mockClear();
    fireEvent.click(
      screen.getByRole("button", { name: "Tarayıcıda giriş yap" })
    );
    expect(desktop.invoke).toHaveBeenCalledWith("auth:sign-in");
    fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
    fireEvent.click(await screen.findByText("Sipariş açmak"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Bu ekrana git" })
    );
    await waitFor(() =>
      expect(screen.getByTestId("screen").textContent).toBe("orders")
    );
  });

  // 4.4 (TASARIM §11 "Rehber turları"): Yardım lists the tours; the first start offers one.
  test("should offer the general tour once and run a tour from Yardım over the screens", async () => {
    mocks.state.value = { status: "active" };
    // jsdom draws nothing: an element on the page counts as visible to the tour.
    Object.defineProperty(Element.prototype, "checkVisibility", {
      configurable: true,
      value: () => true,
    });
    const seen: string[] = [];
    const desktop = {
      invoke: vi.fn(async (channel: string, input?: unknown) => {
        if (channel === "program:seen") return [...seen];
        if (channel === "program:mark-seen") {
          seen.push((input as { key: string }).key);
          return [...seen];
        }
        return undefined;
      }),
    };
    const tours = [
      {
        id: "general",
        title: "Programı tanıyın",
        steps: [
          {
            id: "orders",
            target: "#orders-screen",
            title: "Siparişler",
            content: "Siparişler burada.",
            route: { view: "orders" },
          },
        ],
      },
      {
        id: "task",
        title: "Sipariş aç",
        steps: [
          { id: "one", target: null, title: "Bir adım", content: "Tek adım." },
        ],
      },
    ];
    render(
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        help={[]}
        tours={tours}
      >
        {(route) => (
          <p data-testid="screen" id={`${route.view}-screen`}>
            {route.view}
          </p>
        )}
      </ProgramFrame>
    );
    const start = await screen.findByRole("button", { name: "Turu başlat" });
    await act(async () => {
      fireEvent.click(start);
    });
    expect(desktop.invoke).toHaveBeenCalledWith("program:mark-seen", {
      key: "tour-offer",
    });
    await waitFor(() =>
      expect(screen.getByTestId("screen").textContent).toBe("orders")
    );
    expect(
      await screen.findByRole("dialog", { name: "Siparişler" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bitir" }));
    fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
    fireEvent.click(await screen.findByRole("button", { name: "Sipariş aç" }));
    expect(
      await screen.findByRole("dialog", { name: "Bir adım" })
    ).toBeTruthy();
    delete (Element.prototype as { checkVisibility?: unknown }).checkVisibility;
  });

  test("should offer a named tour, and leave it for later", async () => {
    const desktop = {
      invoke: vi.fn(async (channel: string) =>
        channel === "program:seen" ? [] : undefined
      ),
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        tours={[
          { id: "a", title: "A", steps: [] },
          { id: "b", title: "B", steps: [] },
        ]}
        offerTour="missing"
      >
        {(route) => <p>{route.view}</p>}
      </ProgramFrame>
    );
    expect(screen.queryByRole("button", { name: "Turu başlat" })).toBeNull();
  });

  test("should leave the offer for later", async () => {
    const desktop = {
      invoke: vi.fn(async (channel: string) =>
        channel === "program:seen" ? [] : undefined
      ),
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        tours={[{ id: "b", title: "B", steps: [] }]}
        offerTour="b"
      >
        {(route) => <p>{route.view}</p>}
      </ProgramFrame>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Sonra" }));
    expect(desktop.invoke).toHaveBeenCalledWith("program:mark-seen", {
      key: "tour-offer",
    });
  });

  test("should do without settings, search, help or a subscribe screen", () => {
    mocks.state.value = {
      status: "trial",
      purchase: null,
      trialEndsAt: Date.now() + 86_400_000,
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    expect(screen.queryByText("Yardım")).toBeNull();
    // No subscribe screen: "Abone ol" still opens handijit.com's page (D41).
    mocks.manage.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Abone ol" }));
    expect(mocks.manage).toHaveBeenCalledTimes(1);
  });

  test("should show the canvas's trial box that opens the subscribe screen", async () => {
    mocks.state.value = {
      status: "trial",
      purchase: null,
      trialEndsAt: Date.now() + 6.5 * 86_400_000,
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        subscribeRoute={{ view: "settings" }}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    expect(screen.getByText("6 gün")).toBeTruthy();
    mocks.manage.mockClear();
    mocks.manage.mockRejectedValueOnce(new Error("no bridge"));
    fireEvent.click(screen.getByRole("button", { name: "Abone ol" }));
    // handijit.com's subscription page in the browser, and the subscribe screen in the program.
    expect(mocks.manage).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByTestId("screen").textContent).toBe("settings")
    );
  });

  test("should add Eklentiler to every program's menu and draw the shared screen (D41)", async () => {
    mocks.state.value = { status: "subscribed", purchase: null };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        addonKeys={{ sms: { "api-key": { label: "API anahtarı" } } }}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links.indexOf("Eklentiler")).toBeGreaterThan(
      links.indexOf("Siparişler")
    );
    fireEvent.click(screen.getAllByText("Eklentiler")[0] as HTMLElement);
    expect((await screen.findByTestId("addons")).textContent).toBe(
      "eklentiler sms"
    );
    expect(screen.queryByTestId("screen")).toBeNull();
  });

  test("should draw Eklentiler without provider keys too", async () => {
    mocks.state.value = { status: "subscribed", purchase: null };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={bridge()}
        initial={{ view: "eklentiler" }}
        items={items}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    expect((await screen.findByTestId("addons")).textContent).toBe(
      "eklentiler "
    );
  });

  test("should show a purchase awaited in the canvas box, with Vazgeç", async () => {
    mocks.state.value = {
      status: "trial",
      purchase: { plan: "monthly" },
      trialEndsAt: Date.now() - 86_400_000,
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        subscribeRoute={{ view: "settings" }}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    const line = screen.getByText("Ödeme bekleniyor.");
    expect(line.getAttribute("title")).toMatch(/tarayıcınızda açıldı/);
    expect(screen.getByText("0 gün")).toBeTruthy();
    // 6.0 (S4): "Abone ol" stays the whole trial, also while the page is awaited.
    expect(screen.getByRole("button", { name: "Abone ol" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(mocks.cancelPurchase).toHaveBeenCalledTimes(1);
    // A refused cancel (no bridge) stays quiet: the state main publishes says what happened.
    mocks.cancelPurchase.mockRejectedValueOnce(new Error("refused"));
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    await waitFor(() => expect(mocks.cancelPurchase).toHaveBeenCalledTimes(2));
  });

  test("should open Ayarlar at Abonelik from Abone ol by default (3.1)", async () => {
    mocks.state.value = {
      status: "trial",
      purchase: null,
      trialEndsAt: Date.now() + 3 * 86_400_000,
    };
    const desktop = {
      invoke: vi.fn(async (channel: string) =>
        channel === "program:trial"
          ? [{ key: "siparis", label: "sipariş", used: 2, max: 30 }]
          : channel === "program:seen"
            ? []
            : undefined
      ),
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        settings={{ id: "settings", route: { view: "settings" } }}
      >
        {(route) =>
          route.view === "settings" ? (
            <SettingsPage
              sections={[
                { id: "company", label: "Firma", content: <p>Firma</p> },
                {
                  id: SUBSCRIPTION_SECTION,
                  label: "Abonelik",
                  content: <SubscriptionSettings />,
                },
              ]}
              current="company"
              onSelect={opened}
            />
          ) : (
            <p data-testid="screen">{route.view}</p>
          )
        }
      </ProgramFrame>
    );
    fireEvent.click(screen.getByRole("button", { name: "Abone ol" }));
    await waitFor(() => expect(opened).toHaveBeenCalledWith("subscription"));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(screen.getByText("status true")).toBeTruthy();
    expect(await screen.findByText("2 / 30")).toBeTruthy();
    expect(screen.getByText("Denemede sipariş")).toBeTruthy();
  });

  test("should show the subscription without counters when main answers none", async () => {
    const desktop = {
      invoke: vi.fn(async (channel: string) => {
        if (channel === "program:trial") throw new Error("refused");
        return channel === "program:seen" ? [] : undefined;
      }),
    };
    const view = render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
      >
        {() => <SubscriptionSettings />}
      </ProgramFrame>
    );
    expect(await screen.findByText("status true")).toBeTruthy();
    view.unmount();
    expect(screen.queryByText(/Denemede/)).toBeNull();
  });

  test("should drop counters that came after the section closed, and ignore an unknown section", async () => {
    let answer: (lines: unknown) => void = () => undefined;
    const desktop = {
      invoke: vi.fn((channel: string) =>
        channel === "program:trial"
          ? new Promise((resolve) => {
              answer = resolve;
            })
          : Promise.resolve(channel === "program:seen" ? [] : undefined)
      ),
    };
    const view = render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
      >
        {() => <SubscriptionSettings />}
      </ProgramFrame>
    );
    view.unmount();
    answer([{ key: "a", label: "a", used: 1, max: 2 }]);
    const choose = vi.fn();
    const Asker = (): null => {
      const target = useSettingsTarget();
      useEffect(() => target?.request("nope"), []);
      return null;
    };
    render(
      <SettingsTargetProvider>
        <Asker />
        <SettingsPage
          sections={[{ id: "company", label: "Firma", content: <p>Firma</p> }]}
          current="company"
          onSelect={choose}
        />
      </SettingsTargetProvider>
    );
    await waitFor(() => expect(choose).not.toHaveBeenCalled());
  });

  test("should say so when the key store is denied, and nothing while it answers", async () => {
    const withStore = (canRememberSignIn: boolean) => ({
      invoke: vi.fn(async (channel: string) => {
        if (channel === "program:seen") return [];
        if (channel === "program:info")
          return {
            name: "n",
            product: "p",
            version: "1.2.0",
            addons: [],
            canRememberSignIn,
          };
        return undefined;
      }),
    });
    const frame = (desktop: ReturnType<typeof withStore>) => (
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    const denied = withStore(false);
    const view = render(frame(denied));
    const notice = await screen.findByTestId("sign-in-memory-notice");
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toMatch(
      /Oturumunuz bu bilgisayarda hatırlanamıyor/
    );
    // The program still works under it.
    expect(screen.getByTestId("screen").textContent).toBe("today");
    view.unmount();

    const kept = withStore(true);
    render(frame(kept));
    await waitFor(() =>
      expect(kept.invoke).toHaveBeenCalledWith("program:info")
    );
    expect(screen.queryByTestId("sign-in-memory-notice")).toBeNull();
  });

  test("should show the first start once, then the program (3.1.1)", async () => {
    let seen: string[] = [];
    let answer: (value: string[]) => void = () => undefined;
    const desktop = {
      invoke: vi.fn(async (channel: string, input?: unknown) => {
        if (channel === "program:seen")
          return new Promise((resolve) => {
            answer = resolve;
          });
        if (channel === "program:mark-seen") {
          seen = [...seen, (input as { key: string }).key];
          return seen;
        }
        if (channel === "program:info")
          return {
            name: "n",
            product: "p",
            version: "1.2.0",
            addons: [],
            canRememberSignIn: true,
          };
        return undefined;
      }),
    };
    const frame = (
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        firstRun={(done) => (
          <button type="button" onClick={done}>
            Kurulumu bitir
          </button>
        )}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    const view = render(frame);
    // While the marks load: neither the first start nor the program.
    expect(screen.queryByText("Kurulumu bitir")).toBeNull();
    expect(screen.queryByTestId("screen")).toBeNull();
    await act(async () => answer([]));
    fireEvent.click(await screen.findByText("Kurulumu bitir"));
    expect(await screen.findByTestId("screen")).toBeTruthy();
    // The news first, then the first start: when the program opens, both are kept (3.1.2).
    expect(seen).toEqual(["whats-new.1.2.0", "first-run"]);
    view.unmount();
    // The next start: the mark is there, the program opens at once.
    render(frame);
    await act(async () => answer(seen));
    expect(await screen.findByTestId("screen")).toBeTruthy();
    expect(screen.queryByText("Kurulumu bitir")).toBeNull();
  });

  test("should keep the first start's mark even when the version cannot be read", async () => {
    const marked: string[] = [];
    const desktop = {
      invoke: vi.fn(async (channel: string, input?: unknown) => {
        if (channel === "program:info") throw new Error("refused");
        if (channel === "program:mark-seen") {
          marked.push((input as { key: string }).key);
          return marked;
        }
        return channel === "program:seen" ? [] : undefined;
      }),
    };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
        firstRun={(done) => (
          <button type="button" onClick={done}>
            Şimdilik geç
          </button>
        )}
      >
        {(route) => <p data-testid="screen">{route.view}</p>}
      </ProgramFrame>
    );
    fireEvent.click(await screen.findByText("Şimdilik geç"));
    await waitFor(() => expect(marked).toEqual(["first-run"]));
  });
});
