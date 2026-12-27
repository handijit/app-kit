import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { ProgramRefusalError } from "../../lib/index";
import { useLoad } from "../../lib/program-react";
import {
  AppKitProvider,
  hasUnsavedWork,
  ReadOnlyProvider,
  WriteButton,
  WriteFormDialog,
} from "../../lib/react";
import type { FormRead } from "../../lib/react";
import { renderUi } from "../react-screens/ui";
import { violationsInBothThemes } from "../support/dom";

const READING = "Bilgiler okunuyor.";
const NOTICE = { message: "Süre doldu.", tooltip: "Yalnız okunur" };
const reload = vi.fn<() => void>();
const onSubmit = vi.fn();
const HERE: FormRead = { isLoading: false, error: null, reload };
const COMING: FormRead = { ...HERE, isLoading: true };
const failed = (error: string, again: () => void = reload): FormRead => ({
  isLoading: false,
  error,
  reload: again,
});

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  reload.mockReset();
  onSubmit.mockReset();
});

const settle = (): Promise<void> =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 5));
  });

const save = (): HTMLElement => screen.getByRole("button", { name: "Kaydet" });
/** Why the save is closed, as a screen reader says it. */
const reason = (): string | null =>
  document.getElementById(save().getAttribute("aria-describedby") ?? "")
    ?.textContent ?? null;
const valueOf = (label: string): string =>
  screen.getByLabelText<HTMLInputElement>(label).value;
const retry = (): HTMLElement =>
  screen.getByRole("button", { name: "Yeniden dene" });
/** As a browser sends a form by Enter: through its submit button, or without one. */
const pressEnter = (label: string): void => {
  const field = screen.getByLabelText<HTMLInputElement>(label);
  const form = field.form as HTMLFormElement;
  const [main] = Array.from(form.elements).filter(
    (element) =>
      element instanceof HTMLButtonElement && element.type === "submit"
  ) as HTMLButtonElement[];
  if (main?.disabled !== true) form.requestSubmit();
};

const dialog = (
  reads: readonly FormRead[] | undefined,
  more: Partial<Parameters<typeof WriteFormDialog>[0]> = {},
  isReadOnly = false
): ReactElement => (
  <AppKitProvider>
    <ReadOnlyProvider notice={isReadOnly ? NOTICE : null}>
      <WriteFormDialog
        isOpen
        onClose={() => undefined}
        title="Görüşmeyi bitir"
        submitLabel="Kaydet"
        onSubmit={onSubmit}
        {...(reads === undefined ? {} : { reads })}
        {...more}
      >
        {more.children ?? <input aria-label="Not" />}
      </WriteFormDialog>
    </ReadOnlyProvider>
  </AppKitProvider>
);

describe("a form waits for what it reads (8.26)", () => {
  // Guard: a visit was closed before its plan had arrived, and its fee was never written.
  test("should save nothing while a read is on its way, and say why", async () => {
    const view = renderUi(dialog([HERE, COMING]));
    expect(save().getAttribute("aria-disabled")).toBe("true");
    expect(reason()).toBe(READING);
    fireEvent.click(save());
    pressEnter("Not");
    fireEvent.keyDown(screen.getByLabelText("Not"), {
      key: "Enter",
      ctrlKey: true,
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    view.rerender(dialog([HERE, HERE]));
    pressEnter("Not");
    await settle();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  test("should say why a read failed and read the failed ones again", async () => {
    const others = vi.fn();
    const { container } = renderUi(
      dialog([
        failed("Plan okunamadı."),
        failed("Plan okunamadı."),
        failed(""),
        { ...COMING, reload: others },
      ])
    );
    expect(reason()).toBe("Plan okunamadı.");
    expect(screen.getByRole("alert").textContent).toBe(
      "Plan okunamadı. Yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin.Yeniden dene"
    );
    pressEnter("Not");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await violationsInBothThemes(container)).toEqual([]);
    fireEvent.click(retry());
    expect(reload).toHaveBeenCalledTimes(3);
    expect(others).not.toHaveBeenCalled();
    // Reading again sends no form.
    expect(onSubmit).not.toHaveBeenCalled();
  });

  // Guard: in a long form scrolled down, the sentence at its top was out of sight.
  test("should bring a failed read into sight once", () => {
    const seen = vi.fn();
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(seen);
    const view = renderUi(dialog([COMING]));
    seen.mockClear();
    view.rerender(dialog([failed("Plan okunamadı.")]));
    expect(seen).toHaveBeenCalledTimes(1);
    expect(
      (seen.mock.instances[0] as Element).contains(screen.getByRole("alert"))
    ).toBe(true);
    view.rerender(dialog([failed("Plan okunamadı.")]));
    expect(seen).toHaveBeenCalledTimes(1);
  });

  test("should keep the form's own reason, and say the read-only one first", () => {
    const own = { isSubmitDisabled: true, submitDisabledReason: "Kasa seçin." };
    const view = renderUi(dialog([HERE], own));
    expect(reason()).toBe("Kasa seçin.");
    view.rerender(dialog([COMING], own));
    expect(reason()).toBe(READING);
    view.rerender(dialog([failed("Plan okunamadı.")], own, true));
    expect(reason()).toBe(NOTICE.tooltip);
    expect(retry()).toBeTruthy();
    // One that only prints is open to a read-only program, not to a read on its way.
    view.rerender(dialog([HERE], { isWrite: false }, true));
    expect(save().getAttribute("aria-disabled")).toBeNull();
    view.rerender(dialog([COMING], { isWrite: false }, true));
    expect(reason()).toBe(READING);
  });

  test("should wait for the read of what is chosen now, with useLoad's answer as it is", async () => {
    const answers = new Map<string, (rows: readonly string[]) => void>();
    let isRefused = false;
    const Devices = (): ReactElement => {
      const [customer, setCustomer] = useState("A");
      const devices = useLoad(
        () =>
          isRefused
            ? Promise.reject(
                new ProgramRefusalError({
                  ok: false,
                  code: "NOT_FOUND",
                  message: "Cihazlar okunamadı.",
                })
              )
            : new Promise<readonly string[]>((resolve) => {
                answers.set(customer, resolve);
              }),
        [customer]
      );
      return (
        <WriteFormDialog
          isOpen
          onClose={() => undefined}
          title="Sözleşme"
          submitLabel="Kaydet"
          onSubmit={() => onSubmit(devices.data)}
          reads={[devices]}
        >
          <input
            aria-label="Müşteri"
            value={customer}
            onChange={(event) => setCustomer(event.target.value)}
          />
          {(devices.data ?? []).map((name) => (
            <input key={name} aria-label="Cihaz" readOnly value={name} />
          ))}
        </WriteFormDialog>
      );
    };
    renderUi(
      <AppKitProvider>
        <Devices />
      </AppKitProvider>
    );
    const arrive = (customer: string, rows: readonly string[]) =>
      act(async () => {
        answers.get(customer)?.(rows);
        await Promise.resolve();
      });
    await arrive("A", ["A'nın kombisi"]);
    fireEvent.change(screen.getByLabelText("Müşteri"), {
      target: { value: "B" },
    });
    // A's device is still drawn.
    expect(valueOf("Cihaz")).toBe("A'nın kombisi");
    pressEnter("Müşteri");
    expect(onSubmit).not.toHaveBeenCalled();
    await arrive("B", ["B'nin kliması"]);
    pressEnter("Müşteri");
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(["B'nin kliması"]);
    isRefused = true;
    fireEvent.change(screen.getByLabelText("Müşteri"), {
      target: { value: "C" },
    });
    await settle();
    expect(reason()).toBe("Cihazlar okunamadı.");
    isRefused = false;
    fireEvent.click(retry());
    expect(screen.queryByRole("alert")).toBeNull();
    await arrive("C", []);
    expect(save().getAttribute("aria-disabled")).toBeNull();
  });

  // What arrives after "Yeniden dene" is not the person's answer: Vazgeç has nothing to ask.
  test.each(["click", "keyboard"])(
    "should not take reading again by %s for something entered",
    async (way) => {
      const Late = (): ReactElement => {
        const [name, setName] = useState<string | null>(null);
        return dialog(
          name === null
            ? [failed("Okunamadı.", () => setTimeout(() => setName("Ayşe"), 5))]
            : [HERE],
          {
            children: <input aria-label="Ad" readOnly value={name ?? ""} />,
          }
        );
      };
      renderUi(<Late />);
      await settle();
      const button = retry();
      if (way === "click") fireEvent.pointerDown(button);
      else fireEvent.keyDown(button, { key: "Enter" });
      fireEvent.click(button);
      await settle();
      await settle();
      await settle();
      expect(valueOf("Ad")).toBe("Ayşe");
      expect(hasUnsavedWork()).toBe(false);
    }
  );
});

describe("a button waits for what it writes from (8.26)", () => {
  const page = (
    reads: readonly FormRead[],
    type: "button" | "submit" = "button",
    isReadOnly = false
  ): ReactElement => (
    <AppKitProvider>
      <ReadOnlyProvider notice={isReadOnly ? NOTICE : null}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <input aria-label="Not" />
          <WriteButton
            type={type}
            reads={reads}
            {...(type === "button" ? { onClick: () => onSubmit() } : {})}
          >
            Kaydet
          </WriteButton>
        </form>
      </ReadOnlyProvider>
    </AppKitProvider>
  );

  test("should be closed with the reason until the reads are there", async () => {
    const view = renderUi(page([COMING]));
    expect(reason()).toBe(READING);
    fireEvent.click(save());
    view.rerender(page([failed("Binenler okunamadı.")]));
    expect(reason()).toBe("Binenler okunamadı.");
    expect(await violationsInBothThemes(view.container)).toEqual([]);
    fireEvent.click(save());
    expect(onSubmit).not.toHaveBeenCalled();
    const before = save();
    view.rerender(page([HERE]));
    // The same button: the focus stays on it.
    expect(save()).toBe(before);
    fireEvent.click(save());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  test("should keep Enter from sending the page's form meanwhile", () => {
    const view = renderUi(page([COMING], "submit"));
    pressEnter("Not");
    expect(onSubmit).not.toHaveBeenCalled();
    view.rerender(page([HERE], "submit"));
    pressEnter("Not");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  test("should say the read-only reason first", () => {
    const { container } = renderUi(page([COMING], "button", true));
    expect(container.querySelector("[data-read-only]")).not.toBeNull();
    expect(save().hasAttribute("disabled")).toBe(true);
    expect(reason()).not.toBe(READING);
  });
});
