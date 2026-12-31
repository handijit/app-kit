import { toast } from "@handijitcom/ui";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/** A part that is not looked at here. */
const { hidden } = vi.hoisted(() => ({
  hidden: () => () => null,
}));
vi.mock("@handijitcom/electron/renderer", () => ({
  log: { error: vi.fn() },
  syncTheme: vi.fn(() => () => undefined),
  updateClient: {},
}));
vi.mock("@handijitcom/electron/update-ui", () => ({
  UpdateGate: ({ children }: { children: unknown }) => children,
  UpdateBanner: hidden(),
}));
vi.mock("@handijitcom/license", () => ({ readOnlyNoticeOf: () => null }));
vi.mock("@handijitcom/program-identity/react", () => ({
  ProgramLogo: hidden(),
}));
vi.mock("@handijitcom/license/react", () => ({
  LicenseGate: ({ children }: { children: unknown }) => children,
  LicenseBanner: hidden(),
  LicenseSettings: hidden(),
  useLicense: () => null,
}));

import {
  EngineProvider,
  ProgramFrame,
  useEngine,
  useLoad,
  useProgramClient,
  useTakenBack,
} from "../../lib/program-react";
import type { ProgramBar, ProgramFrameProps } from "../../lib/program-react";
import { LeaveQuestion, RecordPage, useNavigation } from "../../lib/react";

type Route = { view: string; id?: string; section?: string };

/** main's side: what it answers, and its events as the test sends them. */
const main = {
  figures: { open: 3, cash: 125_050 } as Record<string, number | null>,
  record: "Ayşe" as string | null,
  figuresFail: false,
};
const heard = new Map<string, Set<(payload: unknown) => void>>();
const refusal = { ok: false, code: "NOT_FOUND", message: "Kayıt bulunamadı." };
const bridge = {
  invoke: vi.fn(async (channel: string, input?: unknown) => {
    if (channel === "program:seen") return ["first-run"];
    if (channel === "outputs:render")
      return {
        document: { html: "<p>Makbuz</p>", title: "Makbuz", widthMm: 80 },
        error: null,
      };
    if (channel !== "program:invoke") return undefined;
    if ((input as { channel: string }).channel === "bar.read") {
      if (main.figuresFail) throw new Error("IpcError");
      return main.figures;
    }
    return main.record ?? refusal;
  }),
  on: (channel: string, listener: (payload: unknown) => void) => {
    const listeners = heard.get(channel) ?? new Set();
    heard.set(channel, listeners.add(listener));
    return () => void listeners.delete(listener);
  },
};
const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
  });
const tell = async (channel: string): Promise<void> => {
  act(() => heard.get(channel)?.forEach((listener) => listener(null)));
  await settle();
};
const reads = (): number =>
  bridge.invoke.mock.calls.filter(
    ([, input]) =>
      (input as { channel?: string } | undefined)?.channel === "bar.read"
  ).length;

const BAR: ProgramBar<Route> = {
  items: [
    {
      id: "open",
      label: "Açık adisyon",
      kind: "count",
      open: { view: "orders", section: "open" },
      isWarning: true,
    },
    { id: "cash", label: "Kasa", kind: "money", open: { view: "cash" } },
    { id: "debt", label: "Veresiye", kind: "money", open: { view: "debts" } },
  ],
  read: (run) => run("bar.read"),
};

const Record = (): ReactElement => {
  const client = useProgramClient();
  const { data, error } = useLoad(() => client.run<string>("record.read"), []);
  const [note, setNote] = useState("");
  const takenBack = useTakenBack();
  return (
    <>
      <RecordPage
        title={data ?? "Kayıt"}
        isLoading={data === null && error === null}
        error={error}
        tabs={[
          {
            id: "a",
            label: "Bilgi",
            content: (
              <>
                <input
                  aria-label="Not"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
                <LeaveQuestion isDirty={note !== ""} />
              </>
            ),
          },
        ]}
      />
      <button type="button" onClick={takenBack}>
        Aktarımı geri al
      </button>
    </>
  );
};
const Counter = ({ view }: { view: string }): ReactElement => {
  const [count, setCount] = useState(0);
  const { route } = useNavigation<Route>();
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {`${view} ${route.section ?? ""} ${String(count)}`}
    </button>
  );
};

/** A form whose notice offers the paper of what it saved. */
const Saver = (): ReactElement => {
  const { print } = useEngine();
  return (
    <button
      type="button"
      onClick={() => {
        toast.success("Kaydedildi.", {
          action: {
            label: "Yazdır",
            onClick: () => void print({ output: "receipt", record: "1" }),
          },
        });
      }}
    >
      Kaydet
    </button>
  );
};
const saver = (): ReactElement => (
  <EngineProvider
    profile={{ menu: [], modules: [] }}
    terms={() => undefined}
    records={[]}
  >
    <Saver />
  </EngineProvider>
);

const draw = async (props: Partial<ProgramFrameProps<Route>> = {}) => {
  const drawn = render(
    <ProgramFrame<Route>
      name="Deneme"
      glyph="bookmarked-page"
      bridge={bridge}
      initial={{ view: "today" }}
      items={["today", "record", "form"].map((view) => ({
        id: view,
        label: view,
        route: { view },
      }))}
      tabs
      bar={BAR}
      {...props}
    >
      {({ view }) => {
        if (view === "record") return <Record />;
        return view === "form" ? saver() : <Counter view={view} />;
      }}
    </ProgramFrame>
  );
  await settle();
  return drawn;
};
// A `<footer>` inside `main` has no role, and its name is read by nobody.
const bar = () => screen.getByRole("region", { name: "Durum çubuğu" });
const figure = (label: string): string =>
  within(bar()).getByRole("button", { name: new RegExp(`^${label}`) })
    .textContent;
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const menu = async (name: string): Promise<void> => {
  fireEvent.click(screen.getByRole("link", { name }));
  await settle();
};
const field = (): HTMLInputElement =>
  screen.getByRole("textbox", { name: "Not" });

beforeEach(() => {
  main.figures = { open: 3, cash: 125_050 };
  main.record = "Ayşe";
  main.figuresFail = false;
  bridge.invoke.mockClear();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("the figures at the foot", () => {
  test("say nothing known until they are read, never 0, and keep the last when a read fails", async () => {
    main.figuresFail = true;
    await draw();
    expect(figure("Açık adisyon")).toBe("Açık adisyon —");
    main.figuresFail = false;
    await tell("program:wrote");
    expect(figure("Açık adisyon")).toBe("Açık adisyon 3");
    expect(figure("Kasa")).toMatch(/1\.250,50/);
    expect(figure("Veresiye")).toBe("Veresiye —");
    main.figuresFail = true;
    await tell("program:wrote");
    expect(figure("Açık adisyon")).toBe("Açık adisyon 3");
  });

  test("are read after a write of this window and of another, and when the day turns", async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 23, 59, 0) });
    await draw();
    expect(reads()).toBe(1);
    await tell("program:wrote");
    expect(reads()).toBe(2);
    await tell("program:changed");
    expect(reads()).toBe(3);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(reads()).toBe(3);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(reads()).toBe(4);
  });

  test("an answer that comes late does not take the newer one's place", async () => {
    const answers: ((figures: Record<string, number>) => void)[] = [];
    await draw({
      bar: {
        ...BAR,
        read: () => new Promise((resolve) => answers.push(resolve)),
      },
    });
    await tell("program:wrote");
    answers[1]?.({ open: 5 });
    await settle();
    answers[0]?.({ open: 4 });
    await settle();
    expect(figure("Açık adisyon")).toBe("Açık adisyon 5");
  });

  test("Gizle hides the amounts from the eye and the screen reader, and is remembered", async () => {
    const { unmount } = await draw();
    press("Gizle");
    expect(bar().textContent).not.toContain("1.250");
    expect(within(bar()).getByRole("button", { name: /^Kasa/ })).toBe(
      within(bar()).getByRole("button", { name: "Kasa gizli" })
    );
    expect(figure("Açık adisyon")).toBe("Açık adisyon 3");
    unmount();
    await draw();
    press("Göster");
    expect(figure("Kasa")).toMatch(/1\.250,50/);
    expect(localStorage).toHaveLength(0);
  });

  test("a figure opens the list it is of; counts alone have nothing to hide", async () => {
    await draw({ bar: { ...BAR, items: BAR.items.slice(0, 1) } });
    expect(screen.queryByRole("button", { name: "Gizle" })).toBeNull();
    // The figures are the bar's last part, which is what draws them to its edge.
    expect(
      document.querySelector(".hd-status-bar__items:last-child")
    ).not.toBeNull();
    press(/^Açık adisyon/);
    expect(screen.getByText("orders open 0")).toBeTruthy();
  });

  test("the figure whose list is on view says so, and no other", async () => {
    await draw();
    const current = (): (string | null)[] =>
      within(bar())
        .getAllByRole("button")
        .filter((each) => each.getAttribute("aria-current") === "page")
        .map((each) => each.textContent);
    expect(current()).toEqual([]);
    press(/^Açık adisyon/);
    expect(current()).toEqual(["Açık adisyon 3"]);
    press(/^Veresiye/);
    expect(current()).toEqual(["Veresiye —"]);
    await menu("today");
    expect(current()).toEqual([]);
  });

  test("a program without tabs has them too, one with neither is as it was", async () => {
    const { unmount } = await draw({ tabs: undefined as never });
    expect(bar()).toBeTruthy();
    expect(
      screen.queryByRole("navigation", { name: "Açık sekmeler" })
    ).toBeNull();
    unmount();
    await draw({ tabs: undefined as never, bar: undefined as never });
    expect(document.querySelector(".hd-app-shell__frame")).toBeNull();
  });
});

describe("a record in a tab", () => {
  test("deleted elsewhere it says so and offers to close; what is typed stays to be read", async () => {
    await draw({ tabs: { limit: 5 } });
    await menu("record");
    fireEvent.change(field(), { target: { value: "yarım" } });
    main.record = null;
    await tell("program:changed");
    expect(field().value).toBe("yarım");
    expect(screen.getByText("Bu kayıt silinmiş.")).toBeTruthy();
    fireEvent.change(field(), { target: { value: "" } });
    await tell("program:changed");
    expect(screen.queryByRole("textbox", { name: "Not" })).toBeNull();
    press("Sekmeyi kapat");
    expect(screen.getByText("today 0")).toBeTruthy();
  });

  test("an import taken back draws the other tabs anew and leaves what is typed", async () => {
    await draw();
    press("today 0");
    await menu("record");
    fireEvent.change(field(), { target: { value: "yarım" } });
    press("Aktarımı geri al");
    await settle();
    expect(field().value).toBe("yarım");
    await menu("today");
    expect(screen.getByText("today 0")).toBeTruthy();
  });
});

describe("the paper a notice offers", () => {
  test.each(["closed", "behind another"])(
    "is shown when the tab it came from is %s",
    async (state) => {
      await draw();
      await menu("form");
      press("Kaydet");
      if (state === "closed") {
        const strip = screen.getByRole("navigation", { name: "Açık sekmeler" });
        fireEvent.click(
          within(strip)
            .getAllByRole("button", { name: /kapat/i })
            .at(-1) as HTMLElement
        );
        await settle();
      } else await menu("today");
      press("Yazdır");
      await settle();
      expect(
        screen
          .getByTestId("document-preview")
          .closest('[style*="display: none"]')
      ).toBeNull();
      expect(screen.getByRole("dialog", { name: "Makbuz" })).toBeTruthy();
    }
  );
});
