import { Field } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { AppKitProvider, SuggestField } from "../../lib/react";
import type { SuggestFieldProps, SuggestOption } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";

type Customer = SuggestOption & { phone: string };

const ALI: Customer = {
  value: "1",
  label: "Ali Kaya",
  description: "0532 111 22 33 · 34 ABC 123",
  phone: "05321112233",
};
const ALIYE: Customer = { value: "2", label: "Aliye Kaya", phone: "" };

const Host = ({
  search,
  onPick,
  onChange,
  ...props
}: Pick<SuggestFieldProps<Customer>, "search"> &
  Partial<SuggestFieldProps<Customer>>): ReactElement => {
  const [text, setText] = useState("");
  return (
    <AppKitProvider>
      <main>
        <Field label="Müşteri adı">
          {(field) => (
            <SuggestField<Customer>
              {...field}
              {...props}
              label="Müşteri adı"
              value={text}
              search={search}
              onChange={(next, event) => {
                setText(next);
                onChange?.(next, event);
              }}
              onPick={(customer) => {
                setText(customer.label);
                onPick?.(customer);
              }}
            />
          )}
        </Field>
      </main>
    </AppKitProvider>
  );
};

const field = (): HTMLInputElement =>
  screen.getByRole("combobox", { name: "Müşteri adı" });
const type = (text: string): void => {
  fireEvent.change(field(), { target: { value: text } });
};
/** The pause in typing passes, the answer comes and its list is placed (hidden until it is). */
const wait = async (): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
};
const names = (): string[] =>
  screen.queryAllByRole("option").map((row) => row.textContent);
const activeName = (): string | null | undefined => {
  const id = field().getAttribute("aria-activedescendant");
  return id === null ? null : document.getElementById(id)?.textContent;
};

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom does not scroll.
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("SuggestField", () => {
  test("lists the registered ones while a text is typed; one pressed goes to the form", async () => {
    const search = vi.fn(async () => [ALI, ALIYE]);
    const onPick = vi.fn();
    render(<Host search={search} onPick={onPick} />);
    type("al");
    type(" ali ");
    await wait();
    // Once per pause, with the text alone.
    expect(search.mock.calls).toEqual([["ali"]]);
    expect(names()).toEqual([
      "Ali Kaya0532 111 22 33 · 34 ABC 123",
      "Aliye Kaya",
    ]);
    const list = screen.getByRole("listbox", { name: "Müşteri adı" });
    expect(field().getAttribute("aria-controls")).toBe(list.id);
    // The press leaves the focus in the field: leaving it would take the list away first.
    expect(fireEvent.mouseDown(screen.getAllByRole("option")[0]!)).toBe(false);
    fireEvent.click(screen.getAllByRole("option")[0]!);
    expect(onPick).toHaveBeenCalledWith(ALI);
    expect(field().value).toBe("Ali Kaya");
    // The text the pick wrote is not searched again.
    await wait();
    expect(names()).toEqual([]);
    expect(search).toHaveBeenCalledTimes(1);
  });

  test("pressed empty, or opened with an arrow, it lists the latest", async () => {
    const search = vi.fn(async () => [ALIYE]);
    render(<Host search={search} />);
    fireEvent.click(field());
    await wait();
    expect(names()).toEqual(["Aliye Kaya"]);
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(names()).toEqual([]);
    expect(fireEvent.keyDown(field(), { key: "ArrowDown" })).toBe(false);
    await wait();
    expect(names()).toEqual(["Aliye Kaya"]);
    expect(search.mock.calls).toEqual([[""], [""]]);
  });

  test("pressed with a text, it selects it and lists what it finds; a second press leaves the caret", async () => {
    const search = vi.fn(async () => [ALI]);
    render(<Host search={search} />);
    type("Ali Kaya");
    fireEvent.blur(field());
    const press = (): void => {
      fireEvent.mouseDown(field());
      field().focus();
      fireEvent.click(field());
    };
    press();
    await wait();
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 8]);
    expect(search.mock.calls).toEqual([["Ali Kaya"]]);
    expect(names()).toHaveLength(1);
    field().setSelectionRange(3, 3);
    press();
    await wait();
    expect(field().selectionEnd).toBe(3);
    expect(search).toHaveBeenCalledTimes(1);
  });

  test("Escape gives back the text from before the typing", async () => {
    render(<Host search={async () => [ALI, ALIYE]} />);
    type("Aliye");
    await wait();
    fireEvent.click(screen.getAllByRole("option")[1]!);
    type("Al");
    type("Ali K");
    await wait();
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(field().value).toBe("Aliye Kaya");
    await wait();
    expect(names()).toEqual([]);
  });

  test("marks what was typed, whatever its letters' case or accents", async () => {
    const ISIK = { value: "3", label: "IŞIK Çınar", phone: "" };
    render(<Host search={async () => [ISIK, ALI]} />);
    type("cin işik");
    await wait();
    const marks = [...document.querySelectorAll("[role=option] b")];
    expect(marks.map(({ textContent }) => textContent)).toEqual([
      "IŞIK",
      "Çın",
    ]);
  });

  test("a text nothing is found for says it is a new one, and stays as typed", async () => {
    const onPick = vi.fn();
    // An answer that takes a moment, as the disk's does.
    const search = async (): Promise<Customer[]> => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return [];
    };
    render(
      <Host
        search={search}
        onPick={onPick}
        newLabel={(text) => `Yeni müşteri: ${text}`}
      />
    );
    fireEvent.click(field());
    await wait();
    expect(names()).toEqual([]);
    type("Veli Can ");
    await wait();
    expect(names()).toEqual(["Yeni müşteri: Veli Can"]);
    fireEvent.click(screen.getByRole("option"));
    expect(names()).toEqual([]);
    expect(field().value).toBe("Veli Can ");
    expect(onPick).not.toHaveBeenCalled();
  });

  test("none picked, the text stays as typed: Enter and Escape are the form's", async () => {
    const onKey = vi.fn();
    const onPick = vi.fn();
    render(
      <div role="presentation" onKeyDown={({ key }) => onKey(key)}>
        <Host search={async () => [ALI]} onPick={onPick} />
      </div>
    );
    fireEvent.keyDown(field(), { key: "Escape" });
    type("Ali Kayacan");
    await wait();
    expect(fireEvent.keyDown(field(), { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(field(), { key: "Tab" })).toBe(true);
    expect(onKey.mock.calls).toEqual([["Escape"], ["Enter"], ["Tab"]]);
    fireEvent.blur(field());
    expect(names()).toEqual([]);
    expect(field().value).toBe("Ali Kayacan");
    expect(onPick).not.toHaveBeenCalled();
  });

  test("the arrows go round the list, Enter and Tab take the row, Escape closes the list alone", async () => {
    const onKey = vi.fn();
    const onPick = vi.fn();
    render(
      <div role="presentation" onKeyDown={onKey}>
        <Host search={async () => [ALI, ALIYE]} onPick={onPick} />
      </div>
    );
    type("ali");
    await wait();
    const press = (key: string): boolean => fireEvent.keyDown(field(), { key });
    press("ArrowUp");
    expect(activeName()).toBe("Aliye Kaya");
    press("ArrowDown");
    expect(activeName()).toContain("Ali Kaya");
    press("ArrowUp");
    press("ArrowUp");
    expect(activeName()).toContain("Ali Kaya");
    expect(press("Escape")).toBe(false);
    expect(names()).toEqual([]);
    // The dialog around the form does not hear it.
    expect(onKey.mock.calls.map(([{ key }]) => key)).not.toContain("Escape");
    type("aliy");
    await wait();
    press("ArrowDown");
    press("ArrowDown");
    press("Enter");
    expect(onPick).toHaveBeenLastCalledWith(ALIYE);
    type("ali");
    await wait();
    press("ArrowDown");
    // Tab takes the row and still goes on to the next field.
    expect(press("Tab")).toBe(true);
    expect(onPick).toHaveBeenLastCalledWith(ALI);
  });

  test("an older search's answer and a failed one offer nothing", async () => {
    const answers: ((rows: Customer[]) => void)[] = [];
    const search = vi
      .fn<SuggestFieldProps<Customer>["search"]>()
      .mockImplementationOnce(
        () => new Promise((resolve) => answers.push(resolve))
      )
      .mockRejectedValueOnce(new Error("disk"))
      .mockResolvedValue([ALIYE]);
    render(<Host search={search} newLabel={(text) => `Yeni: ${text}`} />);
    type("ali");
    await wait();
    type("aliy");
    await wait();
    await act(async () => answers[0]?.([ALI]));
    expect(names()).toEqual([]);
    type("aliye");
    await wait();
    expect(names()).toEqual(["Aliye Kaya"]);
  });

  test("a pick is taken back by its button, which gives the focus to the field", () => {
    const onClear = vi.fn();
    const { rerender } = render(
      <Host search={async () => []} onClear={onClear} />
    );
    // Something is picked: its text stands in the field.
    type("Ali Kaya");
    fireEvent.click(
      screen.getByRole("button", { name: "Müşteri adı: seçimi kaldır" })
    );
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(field());
    rerender(<Host search={async () => []} onClear={onClear} isReadOnly />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("read-only it only shows; open, it is read as a field with its list", async () => {
    const search = vi.fn(async () => [ALI]);
    const { rerender } = render(<Host search={search} isReadOnly />);
    expect(field().readOnly).toBe(true);
    fireEvent.click(field());
    await wait();
    expect(search).not.toHaveBeenCalled();
    rerender(<Host search={search} onClear={vi.fn()} />);
    type("ali");
    await wait();
    vi.useRealTimers();
    // The list is drawn in the body, outside the page's landmarks.
    for (const root of [screen.getByRole("main"), screen.getByRole("listbox")])
      expect(await violationsInBothThemes(root)).toEqual([]);
  });
});
