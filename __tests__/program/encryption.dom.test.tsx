import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("@handijitcom/electron/renderer", () => ({
  updateClient: {},
  syncTheme: () => () => undefined,
}));
vi.mock("@handijitcom/electron/update-ui", () => ({
  UpdateGate: ({ children }: { children: ReactNode }) => <>{children}</>,
  UpdateBanner: () => null,
}));
vi.mock("@handijitcom/license", () => ({ readOnlyNoticeOf: () => null }));
vi.mock("@handijitcom/program-identity/react", () => ({
  ProgramLogo: ({ label }: { label: string }) => <span>{label}</span>,
}));
vi.mock("@handijitcom/license/react", () => ({
  LicenseGate: ({ children }: { children: ReactNode }) => <>{children}</>,
  LicenseBanner: () => null,
  LicenseSettings: () => null,
  useLicense: () => null,
}));

import {
  BackupSettings,
  ENCRYPTION_TEXTS as T,
  ProgramFrame,
} from "../../lib/program-react";
import { RecoveryCodeForm } from "../../lib/program-react/encryption/recovery-code-form";

const CODE = "AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG";
const READY = { status: "ready", isMemoryLow: false };
const NEW_CODE = { status: "new-code", recoveryCode: CODE };
const SETTINGS = {
  autoEnabled: true,
  keepAuto: 14,
  extraFolder: null,
  lastAutoAt: null,
  extraFolderError: null,
};
const ENTRY = { fileName: "a.zip", kind: "manual", size: 5, createdAt: 1 };

type Answer = unknown | ((input: unknown) => unknown);

/** A bridge whose channels answer in turn; the last answer stays. */
const bridgeOf = (answers: Record<string, Answer[]>) => {
  const all: Record<string, Answer[]> = {
    "program:seen": [[]],
    "backup:list": [[ENTRY]],
    "backup:settings": [SETTINGS],
    ...answers,
  };
  const calls: [string, unknown][] = [];
  const invoke = vi.fn(async (channel: string, input?: unknown) => {
    calls.push([channel, input]);
    const queue = all[channel] ?? [undefined];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next instanceof Error) throw next;
    return next;
  });
  return { bridge: { invoke }, calls };
};

const show = (
  answers: Record<string, Answer[]>,
  encryption: { texts?: object } | null = {}
) => {
  const { bridge, calls } = bridgeOf(answers);
  render(
    <ProgramFrame<{ view: string }>
      name="Klinik"
      glyph="program-frame"
      bridge={bridge}
      initial={{ view: "today" }}
      items={[{ id: "today", label: "Bugün", route: { view: "today" } }]}
      settings={{ id: "settings", route: { view: "settings" } }}
      {...(encryption === null ? {} : { encryption })}
    >
      {() => <BackupSettings bridge={bridge} />}
    </ProgramFrame>
  );
  return calls;
};

const press = async (name: string | RegExp): Promise<void> => {
  fireEvent.click(await screen.findByRole("button", { name }));
};
const type = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const inProgram = () => screen.findByRole("switch");

afterEach(() => vi.useRealTimers());

describe("the screens of an encrypted program", () => {
  test("should ask nothing of a program without encryption", async () => {
    const { bridge, calls } = bridgeOf({});
    render(<BackupSettings bridge={bridge} />);
    await inProgram();
    expect(screen.queryByText(T.backupNote)).toBeNull();
    expect(screen.queryByRole("button", { name: T.renew })).toBeNull();
    expect(calls.some(([name]) => name.startsWith("encryption:"))).toBe(false);
  });

  test("should show and print the first code, and go on only when its end is typed", async () => {
    const calls = show({
      "encryption:state": [NEW_CODE],
      "document:print": [
        { error: "Yazıcı yok." },
        new Error("x"),
        { error: null },
      ],
      "encryption:confirm-code": [
        { error: "Aynı değil.", state: NEW_CODE },
        new Error("x"),
        { error: null, state: READY },
      ],
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: T.codeTitle })
    ).toBeTruthy();
    expect(screen.getByTestId("recovery-code").textContent).toBe(
      CODE.replaceAll("-", "")
    );
    await press(T.print);
    expect(await screen.findByText("Yazıcı yok.")).toBeTruthy();
    await press(T.print);
    expect(await screen.findByText(T.unreachable)).toBeTruthy();
    await press(T.print);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    const printed = calls.findLast(([name]) => name === "document:print")?.[1];
    expect(printed).toMatchObject({
      title: "Klinik Kurtarma kodu",
      html: expect.stringContaining("<span>GGGG</span>"),
    });
    // Off the screen while it is typed, and back when asked for.
    await press(T.taken);
    expect(screen.queryByTestId("recovery-code")).toBeNull();
    await press(T.showAgain);
    expect(screen.getByTestId("recovery-code")).toBeTruthy();
    await press(T.taken);
    const field = screen.getByLabelText(T.checkLabel);
    expect(document.activeElement).toBe(field);
    type(T.checkLabel, "x");
    await press(T.checkConfirm);
    expect(await screen.findByText("Aynı değil.")).toBeTruthy();
    type(T.checkLabel, "FFFFGGGG");
    expect(screen.queryByText("Aynı değil.")).toBeNull();
    await press(T.checkConfirm);
    expect(await screen.findByText(T.unreachable)).toBeTruthy();
    const form = field.closest("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await inProgram();
    expect(
      calls.filter(([name]) => name === "encryption:confirm-code")
    ).toHaveLength(3);
  });

  test("should open another computer's data with its code, or try the key store again", async () => {
    const calls = show({
      "encryption:state": [{ status: "needs-code" }],
      "encryption:retry": [{ status: "needs-code" }],
      "encryption:unlock": [
        { error: "Kod yanlış.", state: { status: "needs-code" } },
        new Error("x"),
        { error: null, state: { status: "ready", isMemoryLow: true } },
      ],
    });
    await press(T.retry);
    await waitFor(() =>
      expect(calls.some(([name]) => name === "encryption:retry")).toBe(true)
    );
    type(T.codeLabel, "a");
    await press(T.unlock);
    expect(await screen.findByText("Kod yanlış.")).toBeTruthy();
    type(T.codeLabel, CODE);
    await press(T.unlock);
    expect(await screen.findByText(T.unreachable)).toBeTruthy();
    const form = screen.getByLabelText(T.codeLabel).closest("form");
    fireEvent.submit(form as HTMLFormElement);
    fireEvent.submit(form as HTMLFormElement);
    await inProgram();
    expect(calls).toContainEqual(["encryption:unlock", { recoveryCode: CODE }]);
    // The file has outgrown the memory: said over every screen.
    expect(screen.getByText(T.lowMemory)).toBeTruthy();
  });

  test("should say that the records open while a code is tried for long", async () => {
    let answer: (value: unknown) => void = () => undefined;
    render(
      <RecoveryCodeForm
        texts={T}
        submitLabel={T.unlock}
        onSubmit={() => new Promise((resolve) => (answer = resolve as never))}
      />
    );
    vi.useFakeTimers();
    type(T.codeLabel, CODE);
    fireEvent.click(screen.getByRole("button", { name: T.unlock }));
    // A code refused at once flashes nothing.
    expect(screen.queryByRole("status")).toBeNull();
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.getByRole("status").textContent).toBe(
      `${T.opening}${T.openingLong}`
    );
    await act(async () => answer("Kod yanlış."));
    expect(screen.queryByText(T.opening)).toBeNull();
    expect(screen.getByText("Kod yanlış.")).toBeTruthy();
  });

  test.each([
    [80, 14, "warning", "(%80 dolu). Kalan yer bu hızla yaklaşık 14 ay yeter."],
    [94, 30, "warning", "yaklaşık 2 yıl yeter. Çalışmaya devam edebilirsiniz."],
    [85, null, "warning", "(%85 dolu). Çalışmaya devam edebilirsiniz."],
    [
      95,
      0,
      "danger",
      "bir aydan kısa süre yeter. Dolunca yeni kayıt yazılamaz.",
    ],
    [99, null, "danger", "(%99 dolu). Dolunca yeni kayıt yazılamaz."],
    [100, 0, "danger", "Programın kayıt alanı doldu; yeni kayıt yazılamıyor."],
  ])(
    "should say how full the data is and what to do: %i percent, %s months",
    async (percent, monthsLeft, tone, words) => {
      show({
        "encryption:state": [{ ...READY, room: { percent, monthsLeft } }],
      });
      await inProgram();
      const said = screen.getByText((text) => text.includes(words));
      expect(said.closest(`[class*="${tone}"]`)).toBeTruthy();
      expect(said.textContent).toContain("imha ed");
    }
  );

  test("should say why the data did not open and try again", async () => {
    show(
      {
        "encryption:state": [new Error("x")],
        "encryption:retry": [
          new Error("x"),
          { status: "failed", reason: "memory", message: "Bellek yetmedi." },
          { status: "off" },
        ],
      },
      { texts: { unreachable: "Ses yok." } }
    );
    expect(await screen.findByText("Ses yok.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: T.restoreBackup })).toBeNull();
    await press(T.retry);
    await press(T.retry);
    expect(await screen.findByText("Bellek yetmedi.")).toBeTruthy();
    await press(T.retry);
    await inProgram();
  });

  test("should offer a backup in place of a damaged file", async () => {
    const calls = show({
      "encryption:state": [
        { status: "failed", reason: "damaged", message: "Dosya bozuk." },
      ],
      "backup:sound": [[]],
      "encryption:retry": [READY],
      "backup:restore": [
        { restored: false },
        new Error("x"),
        { restored: true, areDisposalsUnknown: true },
      ],
    });
    // Nothing to lose is asked about: the file dialog opens at once.
    const pick = (): Promise<void> => press(T.chooseBackup);
    await screen.findByText("Dosya bozuk.");
    await pick();
    await waitFor(() =>
      expect(calls.filter(([name]) => name === "backup:restore")).toHaveLength(
        1
      )
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: T.chooseBackup })
      ).toHaveProperty("disabled", false)
    );
    await pick();
    expect(await screen.findByText(T.restoreFailed)).toBeTruthy();
    await pick();
    await inProgram();
    // Said where the program goes on, since this screen is gone.
    expect(screen.getByText(T.disposalsUnknown)).toBeTruthy();
  });

  // 7.6: the same screen in a program whose data is not encrypted.
  test("should list the sound backups of a plain program's damaged file and restore one", async () => {
    const day = Date.UTC(2026, 11, 20, 9);
    const DAMAGED = {
      status: "failed",
      reason: "damaged",
      message: "Dosya bozuk.",
    };
    const calls = show(
      {
        "encryption:state": [DAMAGED],
        "backup:sound": [
          [
            { ...ENTRY, fileName: "yeni.zip", createdAt: day },
            {
              fileName: "eski.zip",
              kind: "automatic",
              size: 3_400_000,
              createdAt: day - 86_400_000,
            },
          ],
        ],
        "backup:restore": [
          {
            restored: false,
            refusal: { code: "DISK_FULL", message: "Yer yok." },
          },
          { restored: true, missing: ["Sözleşme.docx"] },
        ],
        "encryption:retry": [DAMAGED, { status: "off" }],
      },
      null
    );
    const list = await screen.findByRole("list", { name: T.soundTitle });
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/20.*2026.*Elle · 1 KB/),
      expect.stringMatching(/19.*2026.*Otomatik · 3,2 MB/),
    ]);
    const restore = (row: number): void =>
      void fireEvent.click(
        within(rows[row] as HTMLElement).getByRole("button")
      );
    restore(1);
    expect(await screen.findByText("Yer yok.")).toBeTruthy();
    expect(calls).toContainEqual(["backup:restore", { fileName: "eski.zip" }]);
    await press(T.retry);
    await waitFor(() =>
      expect(within(rows[0] as HTMLElement).getByRole("button")).toHaveProperty(
        "disabled",
        false
      )
    );
    restore(0);
    await inProgram();
    // Said where the program goes on, since this screen is gone.
    expect(screen.getByText(T.restoredMissing(["Sözleşme.docx"]))).toBeTruthy();
    expect(screen.queryByText(T.backupNote)).toBeNull();
  });

  test("should ask a backup's code where the computer has no key, and check them all once it has one (7.10)", async () => {
    const LOST = {
      status: "failed",
      reason: "damaged",
      message: "Dosya bozuk.",
      isKeyMissing: true,
    };
    const refused = (code: string, message: string) => ({
      restored: false,
      refusal: { code, message },
    });
    const NEEDED = refused("RECOVERY_CODE_NEEDED", "Kod.");
    const BROKEN = refused("DAMAGED_BACKUP", "Yedek bozuk.");
    const minute = Date.UTC(2026, 11, 22, 9, 5);
    const calls = show({
      "encryption:state": [
        LOST,
        new Error("x"),
        { ...LOST, isKeyMissing: undefined },
      ],
      "backup:sound": [
        [
          { ...ENTRY, fileName: "b.zip", createdAt: minute + 41_000 },
          { ...ENTRY, fileName: "a.zip", createdAt: minute + 7000 },
          { ...ENTRY, fileName: "c.zip", createdAt: minute - 60_000 },
        ],
        [{ ...ENTRY, fileName: "a.zip", createdAt: minute + 7000 }],
      ],
      "backup:restore": [NEEDED, BROKEN, NEEDED, BROKEN],
    });
    const list = await screen.findByRole("list", { name: T.keylessTitle });
    expect(screen.getByText(T.keylessNote)).toBeTruthy();
    // Two of one minute are told apart by their seconds; the third needs none.
    const rows = within(list).getAllByRole("listitem");
    expect(
      rows.map((row) => /\d\d:\d\d(:\d\d)?/.exec(row.textContent)?.[1])
    ).toEqual([":41", ":07", undefined]);
    // The first look at where things stand gets no answer: the screen stays as it is.
    for (let round = 0; round < 2; round += 1) {
      const back = within(rows[0] as HTMLElement).getByRole("button", {
        name: /:41$/,
      });
      await waitFor(() => expect(back).toHaveProperty("disabled", false));
      fireEvent.click(back);
      const dialog = await screen.findByRole("dialog");
      fireEvent.change(within(dialog).getByLabelText(T.codeLabel), {
        target: { value: CODE },
      });
      fireEvent.click(
        within(dialog).getByRole("button", { name: T.restoreBackup })
      );
      expect(await within(dialog).findByText("Yedek bozuk.")).toBeTruthy();
      fireEvent.click(within(dialog).getByRole("button", { name: T.cancel }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
    // The code was right: from now on only the backups read whole are offered.
    const sound = await screen.findByRole("list", { name: T.soundTitle });
    await waitFor(() =>
      expect(within(sound).getAllByRole("listitem")).toHaveLength(1)
    );
    expect(screen.queryByText(T.keylessNote)).toBeNull();
    expect(calls).toContainEqual(["backup:restore", { fileName: "b.zip" }]);
  });

  test("should start over with empty data only after a plain warning", async () => {
    const calls = show(
      {
        "encryption:state": [
          { status: "failed", reason: "damaged", message: "Dosya bozuk." },
        ],
        "backup:sound": [new Error("x")],
        "backup:start-over": [
          new Error("x"),
          {
            started: false,
            refusal: { code: "READ_ONLY", message: "Klasöre yazılamıyor." },
          },
          { started: true },
        ],
        "encryption:retry": [{ status: "off" }],
      },
      null
    );
    expect(await screen.findByText(T.soundFailed)).toBeTruthy();
    const ask = async (): Promise<HTMLElement> => {
      await press(T.startOver);
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByText(T.startOverBody)).toBeTruthy();
      return dialog;
    };
    const answer = (dialog: HTMLElement, name: string): void =>
      void fireEvent.click(within(dialog).getByRole("button", { name }));
    answer(await ask(), T.cancel);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.some(([name]) => name === "backup:start-over")).toBe(false);
    answer(await ask(), T.startOverConfirm);
    expect(await screen.findByText(T.unreachable)).toBeTruthy();
    answer(await ask(), T.startOverConfirm);
    expect(await screen.findByText("Klasöre yazılamıyor.")).toBeTruthy();
    answer(await ask(), T.startOverConfirm);
    await inProgram();
  });

  test("should drop the sound backups that come after the screen is gone", async () => {
    let answer: (entries: unknown) => void = () => undefined;
    let fail: (cause: unknown) => void = () => undefined;
    const frameOf = (invoke: (channel: string) => Promise<unknown>) => (
      <ProgramFrame<{ view: string }>
        name="Klinik"
        glyph="program-frame"
        bridge={{ invoke }}
        initial={{ view: "today" }}
        items={[]}
        settings={{ id: "settings", route: { view: "settings" } }}
        backupTexts={{ soundChecking: "Bakılıyor…" }}
      >
        {() => <p>program</p>}
      </ProgramFrame>
    );
    const damaged = { status: "failed", reason: "damaged", message: "Bozuk." };
    const bridge = (sound: () => Promise<unknown>) => (channel: string) =>
      channel === "backup:sound" ? sound() : Promise.resolve(damaged);
    for (const [sound, end] of [
      [() => new Promise((resolve) => (answer = resolve)), () => answer([])],
      [
        () => new Promise((_, reject) => (fail = reject)),
        () => fail(new Error("x")),
      ],
    ] as const) {
      const { unmount } = render(frameOf(bridge(sound)));
      // The program's own word for the wait.
      expect((await screen.findByRole("status")).textContent).toBe(
        "Bakılıyor…"
      );
      unmount();
      await act(async () => end());
      expect(screen.queryByText("Bozuk.")).toBeNull();
    }
  });

  test("should draw a plain program whose main has no such channel", async () => {
    show({ "encryption:state": [new Error("no channel")] }, null);
    await inProgram();
  });

  test("should show a waiting line only when the opening takes long", async () => {
    vi.useFakeTimers();
    let open: (state: unknown) => void = () => undefined;
    const { bridge } = bridgeOf({});
    const waiting = {
      invoke: (channel: string, input?: unknown) =>
        channel === "encryption:state"
          ? new Promise((resolve) => (open = resolve))
          : bridge.invoke(channel, input),
    };
    const frame = (
      <ProgramFrame<{ view: string }>
        name="Klinik"
        glyph="program-frame"
        bridge={waiting}
        initial={{ view: "today" }}
        items={[]}
        settings={{ id: "settings", route: { view: "settings" } }}
        encryption={{}}
      >
        {() => <p>program</p>}
      </ProgramFrame>
    );
    const { unmount } = render(frame);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => void vi.advanceTimersByTime(300));
    expect(screen.getByRole("status").textContent).toBe(T.opening);
    act(() => void vi.advanceTimersByTime(1700));
    expect(screen.getByRole("status").textContent).toBe(
      `${T.opening}${T.openingLong}`
    );
    // Gone before the answer: nothing is drawn.
    unmount();
    await act(async () => open(READY));
    expect(screen.queryByText("program")).toBeNull();
  });

  test("should drop an answer that fails after the page is gone", async () => {
    let fail: (cause: unknown) => void = () => undefined;
    const invoke = (channel: string) =>
      channel === "encryption:state"
        ? new Promise((_, reject) => (fail = reject))
        : Promise.resolve([]);
    const { unmount } = render(
      <ProgramFrame<{ view: string }>
        name="Klinik"
        glyph="program-frame"
        bridge={{ invoke }}
        initial={{ view: "today" }}
        items={[]}
        settings={{ id: "settings", route: { view: "settings" } }}
        encryption={{}}
      >
        {() => <p>program</p>}
      </ProgramFrame>
    );
    unmount();
    await act(async () => fail(new Error("x")));
    expect(screen.queryByText(T.failedTitle)).toBeNull();
  });
});

describe("BackupSettings of an encrypted program", () => {
  test("should restore a listed backup and say who was destroyed since is not known", async () => {
    show({
      "encryption:state": [READY],
      "backup:restore": [
        {
          restored: false,
          refusal: { code: "BACKUP_INVALID", message: "Yedek bozuk." },
        },
        { restored: true, areDisposalsUnknown: true },
      ],
    });
    await inProgram();
    expect(screen.getByText(T.backupNote)).toBeTruthy();
    expect(screen.queryByText(T.lowMemory)).toBeNull();
    const restore = async (): Promise<void> => {
      await press("Geri yükle");
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Geri yükle" })
      );
    };
    await restore();
    expect(await screen.findByText("Yedek bozuk.")).toBeTruthy();
    await restore();
    expect(await screen.findByText(T.disposalsUnknown)).toBeTruthy();
    expect(screen.queryByText("Yedek bozuk.")).toBeNull();
  });

  test("should ask for the code of another computer's backup", async () => {
    const needed = {
      restored: false,
      refusal: { code: "RECOVERY_CODE_NEEDED", message: "Kod gerekli." },
    };
    const calls = show({
      "encryption:state": [READY],
      "backup:restore": [
        needed,
        needed,
        {
          restored: false,
          refusal: { code: "RECOVERY_CODE_WRONG", message: "Kod yanlış." },
        },
        new Error("x"),
        { restored: true, areDisposalsUnknown: false },
      ],
    });
    await inProgram();
    const pick = async (): Promise<HTMLElement> => {
      await press(T.chooseBackup);
      await press(T.chooseConfirm);
      return screen.findByRole("dialog", { name: T.backupCodeTitle });
    };
    fireEvent.click(
      within(await pick()).getByRole("button", { name: T.cancel })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const dialog = await pick();
    const send = (): void =>
      void fireEvent.click(
        within(dialog).getByRole("button", { name: T.restoreBackup })
      );
    type(T.codeLabel, CODE);
    send();
    expect(await screen.findByText("Kod yanlış.")).toBeTruthy();
    send();
    expect(await screen.findByText(T.restoreFailed)).toBeTruthy();
    send();
    expect(await screen.findByText(T.restoredElsewhere)).toBeTruthy();
    expect(screen.queryByText(T.disposalsUnknown)).toBeNull();
    expect(calls).toContainEqual(["backup:restore", { recoveryCode: CODE }]);
  });

  test("should renew the code in a dialog and leave the old one when closed", async () => {
    const calls = show({
      "encryption:state": [READY],
      "encryption:renew-code": [
        new Error("x"),
        { recoveryCode: CODE },
        { recoveryCode: CODE },
      ],
      "encryption:cancel-renewal": [new Error("x")],
      "encryption:confirm-code": [{ error: null, state: READY }],
    });
    await inProgram();
    await press(T.renew);
    expect(await screen.findByText(T.renewFailed)).toBeTruthy();
    await press(T.renew);
    await screen.findByRole("dialog", { name: T.codeTitle });
    await press("Kapat");
    await waitFor(() =>
      expect(calls.some(([name]) => name === "encryption:cancel-renewal")).toBe(
        true
      )
    );
    await press(T.renew);
    await press(T.taken);
    await screen.findByRole("dialog", { name: T.checkTitle });
    await press(T.showAgain);
    await screen.findByRole("dialog", { name: T.codeTitle });
    await press(T.taken);
    type(T.checkLabel, "FFFFGGGG");
    await press(T.checkConfirm);
    expect(await screen.findByText(T.renewed)).toBeTruthy();
    // The dialog leaves a moment after the notice comes.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
