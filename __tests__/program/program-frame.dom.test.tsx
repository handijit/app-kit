import { toast } from "@handijitcom/ui";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  syncTheme: vi.fn(() => () => undefined),
  updateClient: {
    install: vi.fn(async () => ({ status: "downloaded" })),
    getState: vi.fn(() => ({ status: "waiting" })),
  },
  answer: vi.fn(),
  logError: vi.fn(),
  state: { value: { status: "expired" } as unknown },
}));
vi.mock("@handijitcom/electron/renderer", () => ({
  log: { error: mocks.logError },
  syncTheme: mocks.syncTheme,
  getTheme: async () => ({ preference: "light", resolved: "light" }),
  onThemeChange: () => () => undefined,
  setThemePreference: vi.fn(),
  updateClient: mocks.updateClient,
}));
vi.mock("@handijitcom/electron/update-ui", () => ({
  UpdateGate: ({ children }: { children: ReactNode }) => <>{children}</>,
  UpdateBanner: ({
    client,
  }: {
    client: { install: () => Promise<unknown> };
  }) => (
    <button onClick={() => void client.install().then(mocks.answer)}>
      update banner
    </button>
  ),
}));
vi.mock("@handijitcom/license", () => ({
  readOnlyNoticeOf: (state: { status?: string } | null) =>
    state?.status === "expired"
      ? { message: "Lisansın süresi doldu.", tooltip: "Yalnız okunur." }
      : null,
}));
vi.mock("@handijitcom/program-identity/react", () => ({
  ProgramLogo: ({ label }: { label: string }) => <span>{label}</span>,
}));
vi.mock("@handijitcom/license/react", () => ({
  LicenseGate: ({
    children,
    programName,
    logo,
  }: {
    children: ReactNode;
    programName: string;
    logo: ReactNode;
  }) => (
    <>
      <p data-testid="license-gate">
        {programName} {logo}
      </p>
      {children}
    </>
  ),
  LicenseBanner: () => <p data-testid="license-banner">lisans şeridi</p>,
  LicenseSettings: ({ isEmbedded }: { isEmbedded?: boolean }) => (
    <p data-testid="license-settings">lisans ayarları {String(isEmbedded)}</p>
  ),
  useLicense: () => mocks.state.value,
}));

import {
  BackupSettings,
  LICENSE_SECTION,
  LicenseSettingsSection,
  ProgramFrame,
  useLoad,
  useTakenBack,
} from "../../lib/program-react";
import {
  HomePage,
  ListDetail,
  ListPage,
  NewRecordPage,
  RecordPage,
  SettingsPage,
  useAppKit,
  useNavigation,
  useReadOnly,
  useUnsavedWork,
  WriteButton,
  WriteFormDialog,
} from "../../lib/react";
import type { ProgramShortcut } from "../../lib/react";
import {
  createDraftStore,
  memoryStorage,
  RecordScreen,
} from "../../lib/records";
import {
  createFiles,
  createProducts,
  PRODUCT,
  term,
} from "../records/support/products";

const ReadOnlyProbe = (): ReactElement => {
  const notice = useReadOnly();
  return (
    <p data-testid="read-only">
      {notice === null ? "yazılır" : notice.message}
    </p>
  );
};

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
  test("should say what happened when a screen breaks, log it, and open the next one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
      >
        {(route) => {
          if (route.view === "today") throw new Error("bozuk kayıt");
          return <p data-testid="screen">{route.view}</p>;
        }}
      </ProgramFrame>
    );
    expect(await screen.findByText("Bir şeyler ters gitti")).toBeTruthy();
    expect(mocks.logError).toHaveBeenCalledWith(
      "Screen error: bozuk kayıt",
      expect.objectContaining({ componentStack: expect.any(String) })
    );
    fireEvent.click(screen.getAllByText("Siparişler")[0] as HTMLElement);
    expect((await screen.findByTestId("screen")).textContent).toBe("orders");
    expect(screen.queryByText("Bir şeyler ters gitti")).toBeNull();
    vi.restoreAllMocks();
  });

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
    expect((await screen.findByTestId("screen")).textContent).toBe("today");
    // The shell's logo, and the gate's above its name.
    expect(screen.getAllByText("Han Dijit Referans logosu")).toHaveLength(2);
    expect(screen.getByText("update banner")).toBeTruthy();
    expect(mocks.syncTheme).toHaveBeenCalled();
    // The license's gate gets the program's name and logo; its strip sits over the screen.
    expect(screen.getByTestId("license-gate").textContent).toBe(
      "Han Dijit Referans Han Dijit Referans logosu"
    );
    expect(screen.getByTestId("license-banner")).toBeTruthy();
    // The program's own items only: no Eklentiler (ORTAK §11).
    expect(
      screen.getAllByRole("link").map((link) => link.textContent)
    ).not.toContain("Eklentiler");
    fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
    // Every program's own topic (8.32): the dark screen, by the words people look for it with.
    for (const word of ["tema", "koyu", "gece modu"]) {
      fireEvent.change(await screen.findByRole("searchbox"), {
        target: { value: word },
      });
      expect(screen.getByText("Koyu ekran (tema)")).toBeTruthy();
      expect(screen.queryByText("Sipariş açmak")).toBeNull();
    }
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    fireEvent.click(await screen.findByText("Sipariş açmak"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Bu ekrana git" })
    );
    await waitFor(() =>
      expect(screen.getByTestId("screen").textContent).toBe("orders")
    );
  });

  test("should tell main of unsaved work and ask before an update restarts the program (8.1)", async () => {
    const desktop = bridge();
    const Work = ({ isDirty }: { isDirty: boolean }): null => {
      useUnsavedWork(isDirty);
      return null;
    };
    const frame = (isDirty: boolean): ReactElement => (
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
      >
        {() => <Work isDirty={isDirty} />}
      </ProgramFrame>
    );
    const { rerender } = render(frame(true));
    await waitFor(() =>
      expect(desktop.invoke).toHaveBeenCalledWith("program:unsaved", {
        isUnsaved: true,
      })
    );
    const install = screen.getByText("update banner");
    fireEvent.click(install);
    fireEvent.click(await screen.findByRole("button", { name: "Ekranda kal" }));
    await waitFor(() =>
      expect(mocks.answer).toHaveBeenLastCalledWith({ status: "waiting" })
    );
    expect(mocks.updateClient.install).not.toHaveBeenCalled();
    // Main does not answer: the program goes on, and closes unasked.
    desktop.invoke.mockRejectedValue(new Error("closed"));
    rerender(frame(false));
    await waitFor(() =>
      expect(desktop.invoke).toHaveBeenLastCalledWith("program:unsaved", {
        isUnsaved: false,
      })
    );
    fireEvent.click(install);
    await waitFor(() =>
      expect(mocks.answer).toHaveBeenLastCalledWith({ status: "downloaded" })
    );
  });

  test("should run the program's own keys on every screen and list them in Yardım", async () => {
    const sell = vi.fn();
    const frame = (shortcuts: readonly ProgramShortcut[]): ReactElement => (
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        help={[
          { id: "a", title: "Sipariş açmak", summary: "Dört adım.", body: "" },
        ]}
        shortcuts={shortcuts}
      >
        {() => <input aria-label="Ad" data-testid="screen" />}
      </ProgramFrame>
    );
    const { unmount } = render(
      frame([
        { id: "sell", shortcut: "F9", label: "Yeni satış", run: sell },
        { id: "plain", shortcut: "n", label: "Yeni not", run: sell },
      ])
    );
    const field = await screen.findByTestId("screen");
    // A function key works in a field, a plain key is typed there; a held key is one press.
    fireEvent.keyDown(field, { key: "F9" });
    fireEvent.keyDown(field, { key: "F9", repeat: true });
    fireEvent.keyDown(field, { key: "n" });
    expect(sell).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "n" });
    expect(sell).toHaveBeenCalledTimes(2);
    // Yardım lists them and finds them; behind the open panel they do nothing.
    fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
    const search = await screen.findByPlaceholderText(
      "Ne yapmak istiyorsunuz?"
    );
    expect(screen.getByText("Bu programın kısayolları")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "F9" });
    expect(sell).toHaveBeenCalledTimes(2);
    fireEvent.change(search, { target: { value: "SATIŞ" } });
    expect(screen.getByText("Yeni satış")).toBeTruthy();
    expect(screen.queryByText("Yeni not")).toBeNull();
    expect(screen.queryByText("Sipariş açmak")).toBeNull();
    fireEvent.change(search, { target: { value: "sipariş" } });
    expect(screen.queryByText("Yeni satış")).toBeNull();
    unmount();
    // A key of the shell is refused where the program's first test sees it.
    const quiet = vi.spyOn(console, "error").mockReturnValue(undefined);
    expect(() =>
      render(
        frame([{ id: "find", shortcut: "Mod+K", label: "Bul", run: sell }])
      )
    ).toThrow(/ProgramFrame: shortcuts that clash: .*shell\.search, find/);
    quiet.mockRestore();
  });

  describe("Ctrl+N (8.19)", () => {
    // The notices outlive a test's tree.
    afterEach(() => act(() => toast.clear()));

    const frame = (
      page: ReactNode,
      props: Partial<Parameters<typeof ProgramFrame<Route>>[0]> = {}
    ): ReactElement => (
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        {...props}
      >
        {() => <div data-testid="screen">{page}</div>}
      </ProgramFrame>
    );
    const press = (): void => {
      fireEvent.keyDown(document.body, { key: "n", ctrlKey: true });
    };
    const list = (label: string, onClick: () => void, isNew?: boolean) => (
      <ListPage
        title="Kişiler"
        primaryAction={{
          label,
          onClick,
          ...(isNew === undefined ? {} : { isNew }),
        }}
        panel={<p>Satır</p>}
      />
    );
    const NONE = "Bu ekranda yeni kayıt yok";

    test("should press the open screen's own button, the page's main one first", async () => {
      mocks.state.value = { status: "active" };
      const main = vi.fn();
      const inner = vi.fn();
      const { rerender } = render(
        frame(
          <>
            {list("Yeni kişi", main)}
            <WriteButton isNew onClick={inner}>
              Yeni not
            </WriteButton>
          </>
        )
      );
      await screen.findByTestId("screen");
      press();
      expect(main).toHaveBeenCalledTimes(1);
      expect(inner).not.toHaveBeenCalled();
      // Another main action leaves the key to the "Yeni …" button; an action can say it is one.
      rerender(
        frame(
          <>
            {list("Okumaları al", main)}
            <WriteButton isNew onClick={inner}>
              Yeni not
            </WriteButton>
          </>
        )
      );
      press();
      expect(inner).toHaveBeenCalledTimes(1);
      rerender(frame(list("İzin yaz", main, true)));
      press();
      expect(main).toHaveBeenCalledTimes(2);
      expect(screen.queryByText(NONE)).toBeNull();
    });

    test("should press Bugün's main action and a record's next step", async () => {
      mocks.state.value = { status: "active" };
      const run = vi.fn();
      const { rerender } = render(
        frame(
          <HomePage
            title="Bugün"
            primaryAction={{ label: "Yeni fırsat", onClick: run }}
            tiles={[]}
            nextUp={[]}
          />
        )
      );
      await screen.findByTestId("screen");
      press();
      expect(run).toHaveBeenCalledTimes(1);
      const record = (label: string): ReactElement => (
        <RecordPage
          title="Yeni Hayat Ltd."
          nextStep={{ label, onClick: run }}
          tabs={[{ id: "a", label: "Genel", content: <p>Yeni Hayat Ltd.</p> }]}
        />
      );
      rerender(frame(record("Yeni teklif")));
      press();
      expect(run).toHaveBeenCalledTimes(2);
      // The open tab's own button goes before the page's next step.
      const inTab = vi.fn();
      rerender(
        frame(
          <RecordPage
            title="Yeni Hayat Ltd."
            nextStep={{ label: "Yeni teklif", onClick: run }}
            tabs={[
              {
                id: "people",
                label: "Yetkililer",
                content: (
                  <WriteButton isNew onClick={inTab}>
                    Yeni yetkili
                  </WriteButton>
                ),
              },
            ]}
          />
        )
      );
      press();
      expect(inTab).toHaveBeenCalledTimes(1);
      expect(run).toHaveBeenCalledTimes(2);
      // A record's own name that begins with "Yeni" is no button of the key.
      rerender(frame(record("Teklifi gönder")));
      press();
      expect(run).toHaveBeenCalledTimes(2);
      expect(await screen.findByText(NONE)).toBeTruthy();
    });

    test("should say once that a screen makes nothing new, and list the key in Yardım", async () => {
      mocks.state.value = { status: "active" };
      const hidden = vi.fn();
      render(
        frame(
          <div hidden>
            <WriteButton isNew onClick={hidden}>
              Yeni not
            </WriteButton>
          </div>,
          {
            help: [
              { id: "a", title: "Sipariş", summary: "Dört adım.", body: "" },
            ],
          }
        )
      );
      await screen.findByTestId("screen");
      press();
      press();
      await waitFor(() => expect(screen.getAllByText(NONE)).toHaveLength(1));
      expect(hidden).not.toHaveBeenCalled();
      fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
      expect(await screen.findByText("Açık ekranda yeni kayıt")).toBeTruthy();
    });

    test("should do nothing behind an open window, so a form opens once", async () => {
      mocks.state.value = { status: "active" };
      const opens = vi.fn();
      const Page = (): ReactElement => {
        const [isOpen, setOpen] = useState(false);
        return (
          <>
            {list("Yeni kişi", () => {
              opens();
              setOpen(true);
            })}
            <WriteFormDialog
              isOpen={isOpen}
              onClose={() => setOpen(false)}
              title="Kişi"
              submitLabel="Kaydet"
              onSubmit={() => undefined}
            >
              <input aria-label="Ad" />
            </WriteFormDialog>
          </>
        );
      };
      render(frame(<Page />));
      await screen.findByTestId("screen");
      press();
      const field = await screen.findByLabelText("Ad");
      fireEvent.keyDown(field, { key: "n", ctrlKey: true });
      press();
      expect(opens).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(NONE)).toBeNull();
    });

    test("should say why nothing is written while the program is read-only", async () => {
      mocks.state.value = { status: "expired" };
      const run = vi.fn();
      const { unmount } = render(frame(list("Yeni kişi", run)));
      await screen.findByTestId("screen");
      press();
      expect(await screen.findByText("Yalnız okunur.")).toBeTruthy();
      expect(run).not.toHaveBeenCalled();
      unmount();
      // Greyed for the screen's own reason: the button says it, the key adds nothing.
      mocks.state.value = { status: "active" };
      render(
        frame(
          <WriteButton isNew disabled onClick={run}>
            Yeni not
          </WriteButton>
        )
      );
      await screen.findByTestId("screen");
      press();
      expect(run).not.toHaveBeenCalled();
      expect(screen.queryByText(NONE)).toBeNull();
    });

    // Guard: the key was off unless a program asked for it, and most did not (8.23.1).
    test('should open the window of a list\'s "Yeni müşteri" in a frame that says nothing of it', async () => {
      mocks.state.value = { status: "active" };
      const Customers = (): ReactElement => {
        const [isOpen, setOpen] = useState(false);
        return (
          <>
            {list("Yeni müşteri", () => setOpen(true))}
            <WriteFormDialog
              isOpen={isOpen}
              onClose={() => setOpen(false)}
              title="Müşteri"
              submitLabel="Kaydet"
              onSubmit={() => undefined}
            >
              <input aria-label="Ad" />
            </WriteFormDialog>
          </>
        );
      };
      const { rerender } = render(frame(<Customers />));
      await screen.findByTestId("screen");
      expect(screen.queryByRole("dialog")).toBeNull();
      press();
      expect(await screen.findByRole("dialog")).toBeTruthy();
      rerender(frame(<p>Raporlar</p>));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      press();
      expect(await screen.findByText(NONE)).toBeTruthy();
    });

    test("should press once on a list with its detail, wherever the focus is", async () => {
      mocks.state.value = { status: "active" };
      const create = vi.fn();
      render(
        frame(
          <ListDetail<{ id: string }>
            title="Öğrenciler"
            columns={[
              { key: "id", label: "Ad", width: "1fr", render: ({ id }) => id },
            ]}
            rows={[{ id: "Ayşe" }]}
            rowKey={({ id }) => id}
            selectedKey={null}
            onSelect={vi.fn()}
            renderDetail={({ id }) => <p>{id}</p>}
            onCreate={create}
            createLabel="Öğrenci ekle"
          />
        )
      );
      await screen.findByTestId("screen");
      fireEvent.keyDown(screen.getByRole("grid"), { key: "n", ctrlKey: true });
      expect(create).toHaveBeenCalledTimes(1);
      press();
      expect(create).toHaveBeenCalledTimes(2);
      expect(screen.queryByText(NONE)).toBeNull();
    });

    test("should start one record on a record screen, wherever the focus is", async () => {
      mocks.state.value = { status: "active" };
      const store = createDraftStore({ storage: memoryStorage() });
      const page = (
        <RecordScreen
          definition={PRODUCT}
          client={createProducts().client}
          files={createFiles()}
          term={term}
          options={vi.fn(async () => [])}
          draftStore={store}
        />
      );
      const { unmount } = render(frame(page));
      const create = await screen.findByRole("button", { name: "Yeni ürün" });
      const pressed = vi.fn();
      create.addEventListener("click", pressed);
      fireEvent.keyDown(await screen.findByRole("grid"), {
        key: "n",
        ctrlKey: true,
      });
      // The screen's own handler took it: the frame does not press the button as well.
      expect(pressed).not.toHaveBeenCalled();
      expect(await screen.findByLabelText(/Ürün adı/)).toBeTruthy();
      unmount();
      render(frame(page));
      (
        await screen.findByRole("button", { name: "Yeni ürün" })
      ).addEventListener("click", pressed);
      press();
      expect(pressed).toHaveBeenCalledTimes(1);
      expect(await screen.findByLabelText(/Ürün adı/)).toBeTruthy();
    });

    test("should keep what is typed on a form's own screen", async () => {
      mocks.state.value = { status: "active" };
      const save = vi.fn();
      render(
        frame(
          <NewRecordPage
            title="Yeni müşteri"
            saveLabel="Kaydet"
            onSave={save}
            onCancel={vi.fn()}
          >
            <input aria-label="Ad" />
          </NewRecordPage>
        )
      );
      await screen.findByTestId("screen");
      const field = screen.getByLabelText<HTMLInputElement>("Ad");
      fireEvent.change(field, { target: { value: "Ayşe" } });
      fireEvent.keyDown(field, { key: "n", ctrlKey: true });
      expect(field.value).toBe("Ayşe");
      expect(save).not.toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    test.each(["Mod+N", "Ctrl+N"])(
      "should leave the key to a program with a %s of its own, listed once",
      async (shortcut) => {
        mocks.state.value = { status: "active" };
        const run = vi.fn();
        const button = vi.fn();
        const own = [{ id: "own.new", shortcut, label: "Yeni randevu", run }];
        const help = [
          { id: "a", title: "Sipariş", summary: "Dört adım.", body: "" },
        ];
        const { unmount } = render(
          frame(list("Yeni kişi", button), { shortcuts: own, help })
        );
        await screen.findByTestId("screen");
        press();
        expect(run).toHaveBeenCalledTimes(1);
        expect(button).not.toHaveBeenCalled();
        fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
        expect(await screen.findAllByText("Yeni randevu")).toHaveLength(1);
        expect(screen.queryByText("Açık ekranda yeni kayıt")).toBeNull();
        unmount();
        // Asked for beside it, the two still clash.
        const quiet = vi.spyOn(console, "error").mockReturnValue(undefined);
        expect(() =>
          render(frame(null, { shortcuts: own, newRecordKey: true }))
        ).toThrow(/program\.new-record, own\.new/);
        quiet.mockRestore();
      }
    );

    test("should do nothing when the program turns the key off", async () => {
      mocks.state.value = { status: "active" };
      const run = vi.fn();
      render(frame(list("Yeni kişi", run), { newRecordKey: false }));
      await screen.findByTestId("screen");
      press();
      expect(run).not.toHaveBeenCalled();
      expect(screen.queryByText(NONE)).toBeNull();
    });
  });

  describe("a read-only program opens no form (8.21)", () => {
    afterEach(() => act(() => toast.clear()));
    const WHY = "Yalnız okunur.";
    const isForm = (route: Route): boolean => route.view === "new-receipt";

    const Screen = ({ route }: { route: Route }): ReactElement => {
      const { navigate } = useNavigation<Route>();
      return (
        <div data-testid="screen">
          <p>{`ekran ${route.view}`}</p>
          <button onClick={() => navigate({ view: "new-receipt" })}>
            bildirimden aç
          </button>
          <button onClick={() => navigate({ view: "orders" })}>liste</button>
        </div>
      );
    };
    const walkIn = vi.fn();
    const frame = (
      props: Partial<Parameters<typeof ProgramFrame<Route>>[0]> = {}
    ): ReactElement => (
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        isWriteRoute={isForm}
        shortcuts={[
          {
            id: "walk-in",
            shortcut: "F3",
            label: "Kapıdan gelen",
            run: walkIn,
            writes: true,
          },
          { id: "till", shortcut: "F4", label: "Kasa", run: walkIn },
        ]}
        help={[
          {
            id: "receipt",
            title: "Mal kabul",
            summary: "Gelen malı yazın.",
            body: "",
            route: { view: "new-receipt" },
          },
        ]}
        {...props}
      >
        {(route) => <Screen route={route} />}
      </ProgramFrame>
    );

    test("should say why, once, and keep the open screen", async () => {
      mocks.state.value = { status: "expired" };
      walkIn.mockClear();
      render(frame());
      await screen.findByText("ekran today");
      fireEvent.click(screen.getByText("bildirimden aç"));
      fireEvent.click(screen.getByText("bildirimden aç"));
      fireEvent.keyDown(document.body, { key: "F3" });
      await waitFor(() => expect(screen.getAllByText(WHY)).toHaveLength(1));
      expect(screen.getByText("ekran today")).toBeTruthy();
      expect(walkIn).not.toHaveBeenCalled();
      // What writes nothing goes on as it did.
      fireEvent.keyDown(document.body, { key: "F4" });
      expect(walkIn).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByText("liste"));
      expect(screen.getByText("ekran orders")).toBeTruthy();
      // A help article's link is one of the ways.
      fireEvent.click(screen.getAllByText("Yardım")[0] as HTMLElement);
      fireEvent.click(await screen.findByText("Mal kabul"));
      fireEvent.click(await screen.findByText("Bu ekrana git"));
      expect(screen.getByText("ekran orders")).toBeTruthy();
    });

    test("should open them while the program is written in, and keep one that is open", async () => {
      mocks.state.value = { status: "active" };
      walkIn.mockClear();
      const { rerender } = render(frame());
      await screen.findByText("ekran today");
      fireEvent.keyDown(document.body, { key: "F3" });
      expect(walkIn).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByText("bildirimden aç"));
      expect(screen.getByText("ekran new-receipt")).toBeTruthy();
      mocks.state.value = { status: "expired" };
      rerender(frame());
      expect(screen.getByText("ekran new-receipt")).toBeTruthy();
      expect(screen.queryByText(WHY)).toBeNull();
    });

    test("should let a guided tour show the form", async () => {
      mocks.state.value = { status: "expired" };
      render(
        frame({
          bridge: {
            invoke: vi.fn(async (channel: string) =>
              /^program:(mark-)?seen$/.test(channel) ? [] : undefined
            ),
          } as never,
          tours: [
            {
              id: "receipt",
              title: "Mal kabul turu",
              steps: [
                {
                  title: "Form",
                  text: "Gelen mal burada yazılır.",
                  route: { view: "new-receipt" },
                },
              ],
            } as never,
          ],
        })
      );
      fireEvent.click(await screen.findByText("Turu başlat"));
      expect(await screen.findByText("ekran new-receipt")).toBeTruthy();
      expect(screen.queryByText(WHY)).toBeNull();
    });
  });

  // 7.15: the restore's own screen tells the others that they hold old data, on view or not.
  test("should read a list again when a restore ends after its screen was left", async () => {
    mocks.state.value = { status: "active" };
    let name = "Old row";
    let finish = (): void => undefined;
    const desktop = {
      invoke: vi.fn(async (channel: string) => {
        if (channel === "backup:restore")
          return new Promise((done) => {
            finish = () => {
              name = "Restored row";
              done({ restored: true });
            };
          });
        if (channel === "backup:list")
          return [{ fileName: "a.zip", kind: "manual", size: 1, createdAt: 1 }];
        if (channel === "backup:settings")
          return { autoEnabled: true, keepAuto: 14, extraFolder: null };
        return channel === "program:seen" ? [] : undefined;
      }),
    };
    const Orders = (): ReactElement => (
      <p>{useLoad(async () => name, ["orders"]).data}</p>
    );
    render(
      <ProgramFrame<Route>
        name="P"
        glyph="bookmarked-page"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
      >
        {(route) =>
          route.view === "orders" ? (
            <Orders />
          ) : (
            <BackupSettings bridge={desktop} />
          )
        }
      </ProgramFrame>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Geri yükle" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Geri yükle",
      })
    );
    await waitFor(() =>
      expect(desktop.invoke).toHaveBeenCalledWith("backup:restore", {
        fileName: "a.zip",
      })
    );
    fireEvent.click(screen.getByRole("link", { name: "Siparişler" }));
    expect(await screen.findByText("Old row")).toBeTruthy();
    await act(async () => finish());
    expect(await screen.findByText("Restored row")).toBeTruthy();
  });

  // 4.4 (TASARIM §11 "Rehber turları"): Yardım lists the tours; the first start offers one.
  test.each([
    { isTyped: false, shown: "yeni", title: "fill the open form anew" },
    { isTyped: true, shown: "yazılan", title: "keep what is being typed" },
  ])(
    "should read again after rows are taken back and $title (8.11)",
    async ({ isTyped, shown }) => {
      const read = vi.fn(async () =>
        read.mock.calls.length === 1 ? "eski" : "yeni"
      );
      const Form = ({ first }: { first: string }): ReactElement => {
        const [value, setValue] = useState(first);
        useUnsavedWork(value !== first);
        return (
          <input
            aria-label="Ad"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        );
      };
      const Screen = (): ReactElement => {
        const { data } = useLoad(read, []);
        const takenBack = useTakenBack();
        return (
          <>
            {data !== null && <Form first={data} />}
            <button onClick={takenBack}>Geri al</button>
          </>
        );
      };
      render(
        <ProgramFrame<Route>
          name="Han Dijit Referans"
          glyph="bookmarked-page"
          bridge={bridge()}
          initial={{ view: "today" }}
          items={items}
        >
          {() => <Screen />}
        </ProgramFrame>
      );
      const field = (): HTMLInputElement =>
        screen.getByLabelText<HTMLInputElement>("Ad");
      await waitFor(() => expect(field().value).toBe("eski"));
      if (isTyped) fireEvent.change(field(), { target: { value: "yazılan" } });
      fireEvent.click(screen.getByRole("button", { name: "Geri al" }));
      await waitFor(() => expect(read.mock.calls.length).toBeGreaterThan(1));
      await waitFor(() => expect(field().value).toBe(shown));
    }
  );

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

  test("should do without settings, search or help", async () => {
    mocks.state.value = { status: "active" };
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
    expect((await screen.findByTestId("screen")).textContent).toBe("today");
  });

  test("should tell every write below it that the program is read-only while the license is not in force", async () => {
    mocks.state.value = { status: "expired" };
    const desktop = bridge();
    const frame = () => (
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={desktop}
        initial={{ view: "today" }}
        items={items}
      >
        {() => <ReadOnlyProbe />}
      </ProgramFrame>
    );
    const view = render(frame());
    expect((await screen.findByTestId("read-only")).textContent).toBe(
      "Lisansın süresi doldu."
    );
    mocks.state.value = { status: "active" };
    view.rerender(frame());
    expect(screen.getByTestId("read-only").textContent).toBe("yazılır");
  });

  test("should give Ayarlar its Lisans section", async () => {
    mocks.state.value = { status: "active" };
    render(
      <ProgramFrame<Route>
        name="Han Dijit Sablon"
        glyph="program-frame"
        bridge={bridge()}
        initial={{ view: "settings" }}
        items={items}
        settings={{ id: "settings", route: { view: "settings" } }}
      >
        {() => (
          <SettingsPage
            sections={[
              { id: "company", label: "Firma", content: <p>Firma</p> },
              {
                id: LICENSE_SECTION,
                content: <LicenseSettingsSection />,
              },
            ]}
            current={LICENSE_SECTION}
            onSelect={opened}
          />
        )}
      </ProgramFrame>
    );
    expect(LICENSE_SECTION).toBe("license");
    expect((await screen.findByTestId("license-settings")).textContent).toBe(
      "lisans ayarları true"
    );
    expect(screen.getAllByText("Lisans").length).toBeGreaterThan(0);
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
          return { name: "n", product: "p", version: "1.2.0" };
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
    await act(async () => undefined);
    await act(async () => answer([]));
    fireEvent.click(await screen.findByText("Kurulumu bitir"));
    expect(await screen.findByTestId("screen")).toBeTruthy();
    // The news first, then the first start: when the program opens, both are kept (3.1.2).
    expect(seen).toEqual(["whats-new.1.2.0", "first-run"]);
    view.unmount();
    // The next start: the mark is there, the program opens at once.
    render(frame);
    await act(async () => undefined);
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

  test("should say the kit's words the program's own way (7.2)", async () => {
    const Words = (): ReactElement => (
      <p>{useAppKit().labels.search.placeholder}</p>
    );
    render(
      <ProgramFrame<Route>
        name="Han Dijit Referans"
        glyph="bookmarked-page"
        bridge={bridge()}
        initial={{ view: "today" }}
        items={items}
        settings={{ id: "settings", route: { view: "settings" } }}
        labels={{ search: { placeholder: "Danışan ara" } }}
      >
        {() => <Words />}
      </ProgramFrame>
    );
    await waitFor(() => expect(screen.getByText("Danışan ara")).toBeTruthy());
  });
});
