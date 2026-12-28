import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  license: { value: { status: "active" } as { status: string } | null },
}));
/** A part that must not be drawn here, by a name the test looks for. */
const { hidden } = vi.hoisted(() => ({ hidden: (name: string) => () => name }));
vi.mock("@handijitcom/electron/renderer", () => ({
  log: { error: vi.fn() },
  syncTheme: vi.fn(() => () => undefined),
  getTheme: async () => ({ preference: "light", resolved: "light" }),
  onThemeChange: () => () => undefined,
  setThemePreference: vi.fn(),
  updateClient: {},
}));
vi.mock("@handijitcom/electron/update-ui", () => ({
  UpdateGate: hidden("güncelleme kapısı"),
  UpdateBanner: hidden("güncelleme"),
}));
vi.mock("@handijitcom/license", () => ({
  readOnlyNoticeOf: (state: { status: string } | null) =>
    state?.status === "expired"
      ? { message: "Lisansın süresi doldu.", tooltip: "Yalnız okunur." }
      : null,
}));
vi.mock("@handijitcom/program-identity/react", () => ({
  ProgramLogo: hidden("logo"),
}));
vi.mock("@handijitcom/license/react", () => ({
  LicenseGate: hidden("etkinleştirme"),
  LicenseBanner: () =>
    mocks.license.value?.status === "expired" ? <p>lisans şeridi</p> : null,
  LicenseSettings: hidden("lisans ayarları"),
  useLicense: () => mocks.license.value,
}));

import {
  ProgramFrame,
  useLoad,
  useProgramClient,
} from "../../lib/program-react";
import type { ProgramFrameProps } from "../../lib/program-react";
import { RecordScreen } from "../../lib/records";
import { useNavigation, WriteButton } from "../../lib/react";
import { createProducts, PRODUCT, term } from "../records/support/products";

type Route = { view: string };
const WINDOWS = { "/mutfak": { view: "kitchen" } } as const;

/** main's side of the bridge: what is written is counted, its events are sent by the test. */
const bridgeWith = () => {
  let orders = 1;
  const heard = new Set<(payload: unknown) => void>();
  return {
    invoke: vi.fn(async (channel: string) =>
      channel === "program:invoke"
        ? orders
        : channel === "program:seen"
          ? []
          : undefined
    ),
    on: vi.fn((channel: string, listener: (payload: unknown) => void) => {
      expect(channel).toBe("program:changed");
      heard.add(listener);
      return () => void heard.delete(listener);
    }),
    heard,
    writeElsewhere: async () => {
      orders += 1;
      await act(async () => {
        for (const listener of heard) listener(null);
        await Promise.resolve();
      });
    },
  };
};

const Orders = (): ReactElement => {
  const client = useProgramClient();
  const { data } = useLoad(() => client.run<number>("orders.count"), []);
  return (
    <>
      <p>{`${String(data)} sipariş`}</p>
      <WriteButton onClick={vi.fn()}>Hazır</WriteButton>
    </>
  );
};

const frame = (
  bridge: ReturnType<typeof bridgeWith>,
  props: Partial<ProgramFrameProps<Route>> = {},
  children: (route: Route) => ReactNode = (route) => (
    <>
      <h1>{route.view}</h1>
      <Orders />
    </>
  )
) => (
  <ProgramFrame<Route>
    name="Han Dijit Restoran"
    glyph="bookmarked-page"
    bridge={bridge}
    initial={{ view: "today" }}
    items={[{ id: "today", label: "Bugün", route: { view: "today" } }]}
    firstRun={() => <p>ilk açılış</p>}
    tours={[{ id: "t", title: "Tur", steps: [] } as never]}
    help={[]}
    windows={WINDOWS}
    {...props}
  >
    {children}
  </ProgramFrame>
);

const settle = () => act(async () => void (await Promise.resolve()));

beforeEach(() => window.history.replaceState(null, "", "/mutfak"));
afterEach(() => {
  window.history.replaceState(null, "", "/");
  mocks.license.value = { status: "active" };
});

describe("ProgramFrame in a further window (8.14)", () => {
  test("should say what happened when its screen breaks", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      frame(bridgeWith(), {}, () => {
        throw new Error("bozuk");
      })
    );
    await settle();
    expect(screen.getByText("Bir şeyler ters gitti")).toBeTruthy();
    vi.restoreAllMocks();
  });

  test("should draw the path's screen alone: no menu, top bar, first start, tour, code or update", async () => {
    const { container } = render(
      frame(bridgeWith(), { encryption: {}, labels: {} })
    );
    await settle();
    expect(screen.getByRole("heading").textContent).toBe("kitchen");
    expect(screen.queryByRole("navigation")).toBeNull();
    for (const text of [
      "ilk açılış",
      "güncelleme",
      "güncelleme kapısı",
      "etkinleştirme",
      "logo",
    ])
      expect(screen.queryByText(text)).toBeNull();
    expect(container.querySelector(".hd-app-shell")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("should read again when another window wrote, and stop listening when it goes", async () => {
    const bridge = bridgeWith();
    const { unmount } = render(frame(bridge));
    await settle();
    expect(screen.getByText("1 sipariş")).toBeTruthy();
    await bridge.writeElsewhere();
    expect(screen.getByText("2 sipariş")).toBeTruthy();
    unmount();
    expect(bridge.heard.size).toBe(0);
  });

  test("should become read-only when the license falls", async () => {
    const bridge = bridgeWith();
    const { rerender } = render(frame(bridge));
    await settle();
    const ready = () => screen.getByRole("button", { name: /Hazır/ });
    expect(ready().getAttribute("aria-disabled")).not.toBe("true");
    expect(screen.queryByText("lisans şeridi")).toBeNull();
    mocks.license.value = { status: "expired" };
    rerender(frame(bridge));
    expect(
      (ready() as HTMLButtonElement).disabled ||
        ready().getAttribute("aria-disabled") === "true"
    ).toBe(true);
    expect(screen.getByText("lisans şeridi")).toBeTruthy();
  });

  test("should read a record's list again too", async () => {
    const { client } = createProducts();
    const list = vi.spyOn(client, "list");
    const bridge = bridgeWith();
    render(
      frame(bridge, {}, () => (
        <RecordScreen definition={PRODUCT} client={client} term={term} />
      ))
    );
    await settle();
    const before = list.mock.calls.length;
    await bridge.writeElsewhere();
    expect(list.mock.calls.length).toBe(before + 1);
  });

  test("should refuse a window whose path has no screen", () => {
    const quiet = vi.spyOn(console, "error").mockReturnValue(undefined);
    window.history.replaceState(null, "", "/bar");
    expect(() => render(frame(bridgeWith()))).toThrow("/bar");
    window.history.replaceState(null, "", "/mutfak");
    expect(() => render(frame(bridgeWith(), { windows: undefined }))).toThrow(
      "/mutfak"
    );
    quiet.mockRestore();
  });

  test("should open no form while the program is read-only, and say why", async () => {
    const Ways = (): ReactElement => {
      const { navigate } = useNavigation<Route>();
      return (
        <button onClick={() => navigate({ view: "new-ticket" })}>
          Yeni fiş
        </button>
      );
    };
    mocks.license.value = { status: "expired" };
    render(
      frame(
        bridgeWith(),
        { isWriteRoute: ({ view }) => view === "new-ticket" },
        (route) => (
          <>
            <h1>{route.view}</h1>
            <Ways />
          </>
        )
      )
    );
    await settle();
    fireEvent.click(screen.getByText("Yeni fiş"));
    expect(screen.getByRole("heading").textContent).toBe("kitchen");
    expect(await screen.findByText("Yalnız okunur.")).toBeTruthy();
  });

  test("should have a way back once its screen has gone on to another", async () => {
    const Ticket = (): ReactElement => {
      const { navigate } = useNavigation<Route>();
      return (
        <>
          <input aria-label="Not" />
          <button onClick={() => navigate({ view: "ticket" })}>Fiş</button>
        </>
      );
    };
    render(
      frame(bridgeWith(), {}, (route) => (
        <>
          <h1>{route.view}</h1>
          <Ticket />
        </>
      ))
    );
    await settle();
    const view = () => screen.getByRole("heading").textContent;
    const back = () => screen.queryByRole("button", { name: "Geri" });
    const goOn = () => fireEvent.click(screen.getByText("Fiş"));
    expect(back()).toBeNull();
    goOn();
    expect(view()).toBe("ticket");
    fireEvent.click(back() as HTMLElement);
    expect(view()).toBe("kitchen");
    expect(back()).toBeNull();
    goOn();
    // In a text the keys belong to the text.
    fireEvent.keyDown(screen.getByLabelText("Not"), {
      key: "ArrowLeft",
      altKey: true,
    });
    expect(view()).toBe("ticket");
    fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
    expect(view()).toBe("kitchen");
    goOn();
    fireEvent.keyDown(window, { key: "[", metaKey: true });
    expect(view()).toBe("kitchen");
  });
});
