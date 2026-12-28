import { readFileSync } from "node:fs";

import { toast } from "@handijitcom/ui";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  NavigationProvider,
  useNavigation,
  Wizard,
  WIZARD_KEYS,
} from "../../lib/react";
import type { WizardProps, WizardStep } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const STEPS: WizardStep[] = [
  {
    id: "firm",
    label: "Firma",
    description: "Unvan ve vergi numarası",
    render: () => <input aria-label="Unvan" />,
  },
  {
    id: "logo",
    label: "Logo",
    isOptional: true,
    render: () => <p>Logo seçin</p>,
  },
  {
    id: "done",
    label: "Özet",
    render: () => <textarea aria-label="Not" />,
  },
];

const renderWizard = (
  props: Partial<WizardProps> = {}
): ReturnType<typeof renderPattern> =>
  renderPattern(
    <Wizard title="Yeni kayıt" steps={STEPS} onFinish={vi.fn()} {...props} />
  );

const root = (): HTMLElement => screen.getByTestId("wizard");
const heading = (): string =>
  screen.getByRole("heading", { level: 2 }).textContent;
/** A key on the focused element inside the wizard (its root when the step has no field). */
const press = (key: string, init: Partial<KeyboardEventInit> = {}): void => {
  const focused = document.activeElement;
  const target =
    focused !== null && root().contains(focused) ? focused : root();
  fireEvent.keyDown(target, { key, ...init });
};
/** Lets the wizard's check (a promise) settle. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe("Wizard", () => {
  test("should show the first step with its fields focused", async () => {
    renderWizard({ testId: "wizard" });
    expect(heading()).toBe("Firma");
    expect(screen.getByText("Adım 1 / 3").textContent).toBe("Adım 1 / 3");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Unvan" })
    );
    expect(screen.getByText("Logo (isteğe bağlı)").textContent).toBe(
      "Logo (isteğe bağlı)"
    );
    expect(screen.getByText("Unvan ve vergi numarası").textContent).toBe(
      "Unvan ve vergi numarası"
    );
    // 1.8: the first step has no Back (a passive button without a reason is a finding).
    expect(screen.queryByRole("button", { name: "Geri" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Vazgeç" })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("8.8: should say a refusal in a notice once the user has left the page", async () => {
    const said = vi.spyOn(toast, "error").mockReturnValue(1);
    for (const hasLeft of [false, true]) {
      let refuse: (cause: Error) => void = () => undefined;
      const { unmount } = renderWizard({
        steps: STEPS.slice(1, 2),
        testId: "wizard",
        onFinish: () =>
          new Promise<void>((_, reject) => {
            refuse = reject;
          }),
      });
      fireEvent.click(screen.getByRole("button", { name: "Bitir" }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      if (hasLeft) unmount();
      await act(async () => {
        refuse(new Error("Bu numara var."));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(said).toHaveBeenCalledTimes(hasLeft ? 1 : 0);
      if (!hasLeft) unmount();
    }
    said.mockRestore();
  });

  test("should document its keys", () => {
    expect(WIZARD_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["wizard.next", "Mod+Enter"],
      ["wizard.back", "Mod+Shift+Enter"],
      ["wizard.cancel", "Escape"],
    ]);
  });

  test("should go on, back and cancel from the keyboard", async () => {
    const onCancel = vi.fn();
    const onStepChange = vi.fn();
    renderWizard({ testId: "wizard", onCancel, onStepChange });
    press("Enter", { ctrlKey: true });
    await settle();
    expect(heading()).toBe("Logo");
    expect(onStepChange).toHaveBeenLastCalledWith(1);
    press("Enter", { ctrlKey: true });
    await settle();
    expect(heading()).toBe("Özet");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Not" })
    );
    expect(screen.getByRole("button", { name: "Bitir" }).textContent).toBe(
      "Bitir"
    );
    press("Enter", { ctrlKey: true, shiftKey: true });
    expect(heading()).toBe("Logo");
    expect(onStepChange).toHaveBeenLastCalledWith(1);
    press("Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("6.0: Enter in a one-line field goes on; in a textarea it is a new line", async () => {
    const onFinish = vi.fn();
    renderWizard({ testId: "wizard", onFinish });
    press("Enter");
    await settle();
    expect(heading()).toBe("Logo");
    press("Enter", { ctrlKey: true });
    await settle();
    expect(heading()).toBe("Özet");
    press("Enter");
    await settle();
    expect(onFinish).not.toHaveBeenCalled();
    press("Enter", { ctrlKey: true });
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  test("6.0: a refused step focuses its first invalid field", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    renderPattern(
      <Wizard
        title="Yeni"
        testId="wizard"
        onFinish={vi.fn()}
        steps={[
          {
            id: "a",
            label: "Kişi",
            validate: () => "Ad yazın.",
            render: () => (
              <>
                <input aria-label="Not" />
                <input aria-label="Ad" aria-invalid="true" />
              </>
            ),
          },
          { id: "b", label: "Son", render: () => <p>son</p> },
        ]}
      />
    );
    press("Enter");
    await settle();
    act(() => {
      vi.runAllTimers();
    });
    vi.useRealTimers();
    expect(heading()).toBe("Kişi");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Ad" })
    );
  });

  test("should not go back from the first step nor cancel without onCancel", () => {
    renderWizard({ testId: "wizard" });
    press("Enter", { ctrlKey: true, shiftKey: true });
    press("Escape");
    expect(heading()).toBe("Firma");
  });

  test("should go on and back with its buttons and cancel with 'Vazgeç'", async () => {
    const onCancel = vi.fn();
    renderWizard({ onCancel });
    fireEvent.click(screen.getByRole("button", { name: "İleri" }));
    await settle();
    expect(heading()).toBe("Logo");
    fireEvent.click(screen.getByRole("button", { name: "Geri" }));
    expect(heading()).toBe("Firma");
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("should keep the step and say what is missing", async () => {
    const validate = vi
      .fn<() => string | null | Promise<string | null>>()
      .mockReturnValueOnce("Unvan yazın")
      .mockResolvedValueOnce(null);
    renderWizard({
      testId: "wizard",
      steps: [{ ...(STEPS[0] as WizardStep), validate }, ...STEPS.slice(1)],
    });
    press("Enter", { ctrlKey: true });
    await settle();
    expect(heading()).toBe("Firma");
    expect(screen.getByRole("alert").textContent).toBe("Unvan yazın");
    expect(await violationsInBothThemes()).toEqual([]);
    press("Enter", { ctrlKey: true });
    await settle();
    expect(heading()).toBe("Logo");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // Guard: under a step longer than the window the sentence was never seen, and İleri seemed dead.
  test("should begin a step on its first field, a choice too, but not a disabled one", () => {
    renderWizard({
      steps: [
        {
          ...(STEPS[0] as WizardStep),
          render: () => (
            <>
              <input type="hidden" />
              <input aria-label="Belge no" disabled />
              <button type="button" role="combobox" aria-label="Tedarikçi" />
              <input type="date" aria-label="Tarih" />
            </>
          ),
        },
      ],
    });
    expect(document.activeElement).toBe(
      screen.getByRole("combobox", { name: "Tedarikçi" })
    );
  });

  test("should bring the sentence into sight when no field is marked", async () => {
    const seen = vi.fn();
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(seen);
    renderWizard({
      steps: [
        { ...(STEPS[0] as WizardStep), validate: () => "Hepsini sayın." },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Bitir" }));
    await waitFor(() => expect(seen).toHaveBeenCalled());
    expect(seen.mock.instances[0]).toBe(
      screen.getByRole("alert").closest(".hd-wizard__problem")
    );
  });

  test("should say why a check that threw failed", async () => {
    renderWizard({
      steps: [
        {
          ...(STEPS[0] as WizardStep),
          validate: () => Promise.reject(new Error("Vergi numarası kayıtlı")),
        },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Bitir" }));
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      "Yeni kayıt: Vergi numarası kayıtlı"
    );
  });

  test("should check once while a check is running", async () => {
    let resolve: (value: string | null) => void = () => undefined;
    const validate = vi.fn(
      () =>
        new Promise<string | null>((done) => {
          resolve = done;
        })
    );
    renderWizard({
      testId: "wizard",
      steps: [{ ...(STEPS[0] as WizardStep), validate }, ...STEPS.slice(1)],
    });
    press("Enter", { ctrlKey: true });
    await settle();
    expect(
      (screen.getByRole("button", { name: "İleri" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    press("Enter", { ctrlKey: true });
    await settle();
    expect(validate).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve(null);
      await Promise.resolve();
    });
    expect(heading()).toBe("Logo");
  });

  test("should finish after the last step and say why a finish failed", async () => {
    const onFinish = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("Kayıt yazılamadı"))
      .mockResolvedValueOnce(undefined);
    renderWizard({ onFinish, stepIndex: 2, finishLabel: "Kaydet" });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      "Yeni kayıt: Kayıt yazılamadı"
    );
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("should keep the step the program gives, within the steps", () => {
    const { rerender } = renderWizard({ stepIndex: 9 });
    expect(heading()).toBe("Özet");
    rerender(
      <Wizard
        title="Yeni kayıt"
        steps={STEPS}
        stepIndex={-3}
        onFinish={vi.fn()}
      />
    );
    expect(heading()).toBe("Firma");
  });

  test("should go back to a step already done by its name, unless told not to", () => {
    const onStepChange = vi.fn();
    const { rerender } = renderWizard({ stepIndex: 2, onStepChange });
    fireEvent.click(screen.getByRole("button", { name: /Firma/ }));
    expect(onStepChange).toHaveBeenCalledWith(0);
    rerender(
      <Wizard
        title="Yeni kayıt"
        steps={STEPS}
        stepIndex={2}
        canJump={false}
        onFinish={vi.fn()}
      />
    );
    expect(screen.queryByRole("button", { name: /Firma/ })).toBeNull();
  });

  test("should draw its loading, failed and empty states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderWizard({ isLoading: true });
    expect(screen.getByText("Yükleniyor").textContent).toBe("Yükleniyor");
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(
      <Wizard
        title="Yeni kayıt"
        steps={STEPS}
        error="Taslak okunamadı"
        onRetry={onRetry}
        onFinish={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Wizard title="Yeni kayıt" steps={[]} onFinish={vi.fn()} />);
    expect(screen.getByText("Kayıt yok").textContent).toBe("Kayıt yok");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should ask before leaving entered data (1.8) and keep the work on 'Vazgeç'", () => {
    const onCancel = vi.fn();
    renderWizard({ testId: "wizard", onCancel, isDirty: true });
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    const question = screen.getByRole("dialog", {
      name: "Yazdıklarınız kaydedilmedi",
    });
    fireEvent.click(
      within(question).getByRole("button", { name: "Ekranda kal" })
    );
    expect(onCancel).not.toHaveBeenCalled();
    press("Escape");
    fireEvent.click(screen.getByRole("button", { name: "Sil ve çık" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("should offer 'Kaydet ve çık' on the last step: its own finish, then the way asked for", async () => {
    const finish = vi.fn<() => Promise<void>>(() => Promise.resolve());
    let missing: string | null = "Ad yazın.";
    const Screens = (): ReactElement => {
      const { route, navigate } = useNavigation();
      if (route.view !== "wizard") return <p>{route.view}</p>;
      return (
        <>
          <button onClick={() => navigate({ view: "menu" })}>Menü</button>
          <Wizard
            title="Yeni kayıt"
            steps={[
              { id: "a", label: "Bir", render: () => <p>bir</p> },
              {
                id: "b",
                label: "İki",
                validate: () => missing,
                render: () => (
                  <>
                    <input aria-label="Not" />
                    <input aria-label="Ad" aria-invalid={missing !== null} />
                  </>
                ),
              },
            ]}
            isDirty
            onCancel={vi.fn()}
            onFinish={async () => {
              await finish();
              navigate({ view: "record" });
            }}
          />
        </>
      );
    };
    renderPattern(
      <NavigationProvider initial={{ view: "wizard" }}>
        <Screens />
      </NavigationProvider>
    );
    const click = (name: string): void => {
      fireEvent.click(screen.getByRole("button", { name }));
    };
    const rest = async (): Promise<void> => {
      for (let turn = 0; turn < 6; turn += 1) await settle();
    };
    const SAVE = "Kaydet ve çık";
    // A step before the last has nothing to save yet.
    click("Menü");
    expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
    click("Ekranda kal");
    click("İleri");
    await rest();
    // Refused: the page stays, on the field.
    click("Menü");
    click(SAVE);
    await rest();
    expect(finish).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText("Ad"));
    // From Vazgeç the finish leaves by itself, as "Bitir" does.
    click("Vazgeç");
    click(SAVE);
    await rest();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(finish).not.toHaveBeenCalled();
    missing = null;
    click("Menü");
    click(SAVE);
    await rest();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(screen.getByText("menu")).toBeTruthy();
  });

  test("should ask before the menu or Back drops entered data (8.3), not at its own ends", async () => {
    const saving = vi.fn<() => Promise<void>>();
    const Screens = (): ReactElement => {
      const { route, navigate, back } = useNavigation();
      if (route.view !== "wizard")
        return (
          <button onClick={() => navigate({ view: "wizard" })}>Başla</button>
        );
      return (
        <>
          <button onClick={() => navigate({ view: "menu" })}>Menü</button>
          <Wizard
            title="Yeni kayıt"
            testId="wizard"
            steps={STEPS.slice(0, 1)}
            isDirty
            onCancel={back}
            onFinish={async () => {
              await saving();
              back();
            }}
          />
        </>
      );
    };
    renderPattern(
      <NavigationProvider initial={{ view: "home" }}>
        <Screens />
      </NavigationProvider>
    );
    const click = (name: string): void => {
      fireEvent.click(screen.getByRole("button", { name }));
    };
    const question = (): HTMLElement | null =>
      screen.queryByRole("dialog", { name: "Yazdıklarınız kaydedilmedi" });
    const isOpen = (): boolean => screen.queryByTestId("wizard") !== null;
    click("Başla");
    click("Menü");
    const asked = question() as HTMLElement;
    fireEvent.click(within(asked).getByRole("button", { name: "Ekranda kal" }));
    expect(isOpen()).toBe(true);
    // A finish that was refused leaves the work, and the question, in place.
    saving.mockRejectedValueOnce(new Error("Numara kullanılıyor."));
    click("Bitir");
    await settle();
    await settle();
    click("Menü");
    expect(question()).not.toBeNull();
    click("Sil ve çık");
    expect(isOpen()).toBe(false);
    // Its own ends do not ask a second time.
    click("Başla");
    press("Escape");
    click("Sil ve çık");
    expect(isOpen()).toBe(false);
    expect(question()).toBeNull();
    click("Başla");
    click("Bitir");
    await settle();
    await settle();
    expect(isOpen()).toBe(false);
  });
});

describe("long step names (2.4.2)", () => {
  test("wrap instead of being cut short, every word on screen", () => {
    const css = readFileSync("lib/react/styles.css", "utf8");
    const rule = /\.hd-wizard__step-name \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).not.toMatch(/nowrap|ellipsis|overflow:\s*hidden|line-clamp/u);
    expect(rule).toContain("overflow-wrap: anywhere");
    const names = [
      "Araç",
      "Şikâyet ve kabul formu",
      "Fotoğraf ve imza",
      "Özet ve iş emrinin açılması",
    ];
    renderPattern(
      <Wizard
        title="Araç kabul"
        steps={names.map((label, index) => ({
          id: String(index),
          label,
          render: () => <p>{label}</p>,
        }))}
        onFinish={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    // The whole name is the text, not a shortened one with a tooltip.
    for (const name of names)
      expect(
        [...document.querySelectorAll(".hd-wizard__step-name")].some(
          (element) => element.textContent === name
        )
      ).toBe(true);
  });

  test("should take the sentence of a failed check away once the step is answered", async () => {
    renderWizard({
      testId: "wizard",
      steps: [
        {
          id: "file",
          label: "Dosya",
          render: () => (
            <>
              <p>Dosyayı seçin</p>
              <input aria-label="Yol" />
              <button type="button">Dosya seç</button>
            </>
          ),
          validate: () => "Önce dosyayı seçin.",
        },
        ...STEPS.slice(1),
      ],
    });
    const fail = async (): Promise<void> => {
      fireEvent.click(screen.getByRole("button", { name: "İleri" }));
      await settle();
      expect(screen.getByText("Önce dosyayı seçin.").tagName).not.toBe("");
    };
    const isSaid = (): boolean =>
      screen.queryByText("Önce dosyayı seçin.") !== null;
    await fail();
    // A press on nothing answers nothing.
    fireEvent.click(screen.getByText("Dosyayı seçin"));
    expect(isSaid()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Dosya seç" }));
    expect(isSaid()).toBe(false);
    await fail();
    fireEvent.input(screen.getByRole("textbox", { name: "Yol" }), {
      target: { value: "a" },
    });
    expect(isSaid()).toBe(false);
    // Nothing is said: another answer changes nothing.
    fireEvent.click(screen.getByRole("button", { name: "Dosya seç" }));
    expect(isSaid()).toBe(false);
  });
});
