import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { NewRecordPage, ReadOnlyProvider, Wizard } from "../../lib/react";
import type { FormRead, WizardProps, WizardStep } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const READING = "Bilgiler okunuyor.";
const NOTICE = { message: "Süre doldu.", tooltip: "Yalnız okunur" };
const reload = vi.fn<() => void>();
const onFinish = vi.fn();
const HERE: FormRead = { isLoading: false, error: null, reload };
const COMING: FormRead = { ...HERE, isLoading: true };
const FAILED: FormRead = { ...HERE, error: "Araçlar okunamadı." };

beforeEach(() => {
  reload.mockReset();
  onFinish.mockReset();
});

const settle = (): Promise<void> =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
const button = (name: string): HTMLElement =>
  screen.getByRole("button", { name });
/** Why a button is closed, as a screen reader says it. */
const reasonOf = (name: string): string | null =>
  document.getElementById(button(name).getAttribute("aria-describedby") ?? "")
    ?.textContent ?? null;
/** Every way to press the main action: its button, Enter in the field and ⌘↵. */
const pressAll = async (name: string): Promise<void> => {
  const field = screen.getByRole("textbox");
  fireEvent.click(button(name));
  await settle();
  fireEvent.keyDown(field, { key: "Enter" });
  await settle();
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  await settle();
};

const step = (id: string, more: Partial<WizardStep> = {}): WizardStep => ({
  id,
  label: id,
  render: () => <input aria-label={id} />,
  ...more,
});
const wizard = (
  steps: readonly WizardStep[],
  more: Partial<WizardProps> = {}
) => (
  <Wizard title="Yeni kiralama" steps={steps} onFinish={onFinish} {...more} />
);

describe("a new record waits for what it reads (8.27)", () => {
  const page = (reads: readonly FormRead[], isReadOnly = false) => (
    <ReadOnlyProvider notice={isReadOnly ? NOTICE : null}>
      <NewRecordPage
        title="Yeni kiralama"
        saveLabel="Kirala"
        onSave={onFinish}
        reads={reads}
      >
        <input aria-label="Müşteri" />
      </NewRecordPage>
    </ReadOnlyProvider>
  );

  // Guard: a class was changed and saved at once: the contract took the last class's first car.
  test("should save by no way while a read is on its way, then by the first press", async () => {
    const { rerender } = renderPattern(page([HERE, COMING]));
    expect(reasonOf("Kirala")).toBe(READING);
    await pressAll("Kirala");
    expect(onFinish).not.toHaveBeenCalled();
    rerender(page([HERE, HERE]));
    expect(reasonOf("Kirala")).toBeNull();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  test("should say why a read failed and read it again", async () => {
    renderPattern(page([FAILED, HERE]));
    expect(reasonOf("Kirala")).toBe(FAILED.error);
    expect(screen.getByRole("alert").textContent).toContain(FAILED.error);
    await pressAll("Kirala");
    expect(onFinish).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(button("Yeniden dene"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  // Guard: under a form longer than the window only the greyed button was seen, not why.
  test("should bring a failed read into sight once, and leave the focus where it is", () => {
    const seen = vi.fn();
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(seen);
    const { rerender } = renderPattern(page([COMING]));
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "Ayşe" } });
    seen.mockClear();
    rerender(page([FAILED]));
    const block = screen.getByRole("alert").closest(".hd-wizard__problem");
    expect(seen.mock.instances).toContain(block);
    expect(document.activeElement).toBe(field);
    expect((field as HTMLInputElement).value).toBe("Ayşe");
    // Drawn again, and read again: it stays where the person is.
    seen.mockClear();
    rerender(page([{ ...FAILED }]));
    rerender(page([COMING]));
    expect(seen).not.toHaveBeenCalled();
    rerender(page([FAILED]));
    expect(seen).toHaveBeenCalled();
  });

  test("should say the read-only reason first", async () => {
    renderPattern(page([COMING], true));
    expect(document.querySelector("[data-read-only]")).not.toBeNull();
    expect(reasonOf("Kirala")).toBeNull();
    await pressAll("Kirala");
    expect(onFinish).not.toHaveBeenCalled();
  });
});

describe("a wizard waits for what it reads (8.27)", () => {
  test("should walk the steps meanwhile and hold what writes", async () => {
    const steps = [step("Araç"), step("Teslim")];
    const { rerender } = renderPattern(wizard(steps, { reads: [COMING] }));
    expect(reasonOf("İleri")).toBeNull();
    fireEvent.click(button("İleri"));
    await settle();
    expect(reasonOf("Bitir")).toBe(READING);
    await pressAll("Bitir");
    expect(onFinish).not.toHaveBeenCalled();
    // The way back is open.
    expect(button("Geri").getAttribute("aria-disabled")).toBeNull();
    rerender(wizard(steps, { reads: [HERE] }));
    fireEvent.click(button("Bitir"));
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  test("should tell of a failed read from the first step on", async () => {
    renderPattern(wizard([step("Araç"), step("Teslim")], { reads: [FAILED] }));
    expect(screen.getByRole("alert").textContent).toContain(FAILED.error);
    expect(reasonOf("İleri")).toBeNull();
    fireEvent.click(button("Yeniden dene"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  // Guard: known since the first step, it was under the fold again on the step it holds.
  test("should bring it into sight again on the step it holds, not on the ones it does not", async () => {
    const seen = vi.fn();
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(seen);
    renderPattern(
      wizard([step("Araç"), step("Ek hizmet"), step("Teslim")], {
        reads: [FAILED],
      })
    );
    seen.mockClear();
    fireEvent.click(button("İleri"));
    await settle();
    expect(seen).not.toHaveBeenCalled();
    fireEvent.click(button("İleri"));
    await settle();
    expect(reasonOf("Bitir")).toBe(FAILED.error);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  test("should not leave a step before its own reads are there, nor write without them", async () => {
    const validate = vi.fn(() => null);
    const steps = (first: FormRead, second: FormRead) => [
      step("Araç", { reads: [first], validate }),
      step("Ek hizmet", { reads: [second] }),
      step("Teslim"),
    ];
    const { rerender } = renderPattern(wizard(steps(COMING, COMING)));
    expect(reasonOf("İleri")).toBe(READING);
    await pressAll("İleri");
    expect(validate).not.toHaveBeenCalled();
    // The next step's read keeps nobody on this one.
    rerender(wizard(steps(HERE, COMING)));
    fireEvent.click(button("İleri"));
    await settle();
    expect(reasonOf("İleri")).toBe(READING);
    rerender(wizard(steps(HERE, HERE)));
    fireEvent.click(button("İleri"));
    await settle();
    expect(reasonOf("Bitir")).toBeNull();
    // Chosen on an earlier step and read anew: the finish waits for it as well.
    rerender(wizard(steps(COMING, HERE)));
    expect(reasonOf("Bitir")).toBe(READING);
    // One given twice is read again once.
    const given = steps(FAILED, HERE);
    rerender(wizard(given, { reads: [FAILED] }));
    fireEvent.click(button("Yeniden dene"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("should hold a step that writes, and a finish that writes nothing too", async () => {
    const { rerender } = renderPattern(
      wizard([step("Araç", { isWrite: true }), step("Teslim")], {
        reads: [COMING],
      })
    );
    expect(reasonOf("İleri")).toBe(READING);
    await pressAll("İleri");
    expect(screen.getByRole("textbox", { name: "Araç" })).toBeTruthy();
    rerender(wizard([step("Araç")], { reads: [COMING], isWrite: false }));
    expect(reasonOf("Bitir")).toBe(READING);
  });
});
