import type { FieldDef } from "@handijitcom/engine-kit";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { RECORD_TEXTS, RecordField } from "../../lib/records";
import type { FieldRenderer, RefOptions } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { Ui } from "./support/ui";

const flush = async (): Promise<void> => {
  await act(async () => {
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
  });
};

const pause = async (ms: number): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

/** One field in a form of its own, its value shown as JSON beside it. */
const Harness = ({
  field,
  initial = null,
  options,
  render: renderer,
  display,
  error,
  isReadOnly,
}: {
  field: FieldDef;
  initial?: unknown;
  options?: RefOptions;
  render?: FieldRenderer;
  display?: string;
  error?: string;
  isReadOnly?: boolean;
}): ReactElement => {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <Ui>
      <main>
        <RecordField
          name="f"
          field={field}
          label="Alan"
          value={value}
          onChange={setValue}
          resolve={(text) =>
            typeof text === "string" ? text : `[${text.term}]`
          }
          options={options}
          render={renderer}
          display={display}
          error={error}
          isReadOnly={isReadOnly}
        />
        <output data-testid="value">{JSON.stringify(value)}</output>
      </main>
    </Ui>
  );
};

const value = (): unknown =>
  JSON.parse(screen.getByTestId("value").textContent ?? "null");
const control = (): HTMLInputElement =>
  screen.getByTestId("field-f") as HTMLInputElement;

describe("RecordField", () => {
  test("should type text, a note, an e-mail, a phone, a code and the tax kinds as text", () => {
    const cases: readonly [FieldDef, string, string | null][] = [
      [{ kind: "text", label: "A", maxLength: 5 }, "text", "5"],
      [{ kind: "text", label: "A", multiline: true }, "", null],
      [{ kind: "email", label: "A" }, "email", null],
      [{ kind: "phone", label: "A" }, "tel", null],
      [{ kind: "code", label: "A", maxLength: 8 }, "text", "8"],
      [{ kind: "iban", label: "A" }, "text", "32"],
      [{ kind: "vkn", label: "A" }, "text", "10"],
      [{ kind: "tckn", label: "A" }, "text", "11"],
    ];
    for (const [field, type, maxLength] of cases) {
      const view = render(<Harness field={field} />);
      expect(control().getAttribute("maxlength"), field.kind).toBe(maxLength);
      if (type !== "") expect(control().type, field.kind).toBe(type);
      fireEvent.change(control(), { target: { value: "abc" } });
      expect(value(), field.kind).toBe("abc");
      view.unmount();
    }
    const view = render(<Harness field={{ kind: "vkn", label: "A" }} />);
    expect(control().inputMode).toBe("numeric");
    view.unmount();
    render(<Harness field={{ kind: "iban", label: "A" }} initial={5} />);
    expect(control().inputMode).toBe("text");
    expect(control().value).toBe("");
  });

  test("should take an integer, a percent, a day, a time and an instant", () => {
    let view = render(<Harness field={{ kind: "integer", label: "A" }} />);
    fireEvent.change(control(), { target: { value: "12" } });
    expect(value()).toBe(12);
    view.unmount();
    view = render(
      <Harness field={{ kind: "integer", label: "A", min: 1 }} initial="x" />
    );
    expect(control().value).toBe("");
    view.unmount();
    view = render(
      <Harness field={{ kind: "number", scale: "ppm", label: "A" }} />
    );
    expect(screen.getByText("%")).toBeTruthy();
    fireEvent.change(control(), { target: { value: "1,5" } });
    expect(value()).toBe(15_000);
    view.unmount();
    view = render(
      <Harness
        field={{ kind: "number", scale: "kurus", label: "A", min: 100 }}
        initial={12_550}
      />
    );
    expect(control().value).toBe("125,50");
    expect(screen.queryByText("%")).toBeNull();
    fireEvent.change(control(), { target: { value: "1,500" } });
    expect(value()).toBe(150_000);
    view.unmount();
    view = render(
      <Harness
        field={{ kind: "number", scale: "qty4", label: "A" }}
        initial="x"
      />
    );
    expect(control().value).toBe("");
    view.unmount();
    view = render(<Harness field={{ kind: "date", label: "A" }} />);
    fireEvent.change(control(), { target: { value: "2026-11-14" } });
    expect(value()).toBe("2026-11-14");
    fireEvent.change(control(), { target: { value: "" } });
    expect(value()).toBeNull();
    view.unmount();
    view = render(<Harness field={{ kind: "time-of-day", label: "A" }} />);
    expect(control().type).toBe("time");
    fireEvent.change(control(), { target: { value: "09:30" } });
    expect(value()).toBe("09:30");
    view.unmount();
    view = render(<Harness field={{ kind: "instant", label: "A" }} />);
    fireEvent.change(control(), { target: { value: "2026-11-14T09:30" } });
    expect(value()).toBe("2026-11-14T06:30:00.000Z");
    expect(control().value).toBe("2026-11-14T09:30");
    view.unmount();
  });

  test("should draw a yes/no as a switch with its own label, and a choice with its options' terms", () => {
    let view = render(
      <Harness field={{ kind: "boolean", label: "A" }} initial={false} />
    );
    fireEvent.click(screen.getByRole("switch", { name: "Alan" }));
    expect(value()).toBe(true);
    view.unmount();
    view = render(
      <Harness field={{ kind: "boolean", label: "A" }} isReadOnly />
    );
    expect((screen.getByRole("switch") as HTMLInputElement).disabled).toBe(
      true
    );
    view.unmount();
    view = render(
      <Harness
        field={{
          kind: "choice",
          label: "A",
          options: [{ value: "x", label: { term: "x.term" } }],
        }}
      />
    );
    fireEvent.click(screen.getByRole("combobox", { name: /^Alan/ }));
    fireEvent.click(screen.getByRole("option", { name: "[x.term]" }));
    expect(value()).toBe("x");
    expect(
      screen.getByRole("combobox", { name: /^Alan/ }).textContent
    ).toContain("[x.term]");
    view.unmount();
  });

  test("should mark a required field, show its help or a read-only note, and its problem", async () => {
    let view = render(
      <Harness
        field={{
          kind: "text",
          label: "A",
          required: true,
          help: { term: "h" },
        }}
        error="Alan boş bırakılamaz."
      />
    );
    expect(screen.getByText(RECORD_TEXTS.form.required)).toBeTruthy();
    expect(screen.getByText("[h]")).toBeTruthy();
    expect(screen.getByText("Alan boş bırakılamaz.")).toBeTruthy();
    expect(control().getAttribute("aria-invalid")).toBe("true");
    expect(await violationsInBothThemes()).toEqual([]);
    view.unmount();
    view = render(
      <Harness
        field={{ kind: "text", label: "A", readOnly: true }}
        isReadOnly
      />
    );
    // A read-only value reads as text under its label, "–" for none, with no help of its own.
    expect(screen.queryByText(RECORD_TEXTS.form.readOnly)).toBeNull();
    expect(screen.getByLabelText("Alan").tagName).toBe("OUTPUT");
    expect(screen.getByLabelText("Alan").textContent).toBe("–");
    expect(await violationsInBothThemes()).toEqual([]);
    view.unmount();
    view = render(
      <Harness
        field={{ kind: "text", label: "A", readOnly: true, help: "Yardım" }}
      />
    );
    expect(screen.getByText("Yardım")).toBeTruthy();
    expect(screen.queryByText(RECORD_TEXTS.form.readOnly)).toBeNull();
    view.unmount();
    render(<Harness field={{ kind: "boolean", label: "A", help: "Açık" }} />);
    expect(screen.getByText("Açık")).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should write an ungrouped integer as it is and read a locked value as text", () => {
    const year: FieldDef = { kind: "integer", label: "Yıl", grouping: false };
    let view = render(<Harness field={year} initial={2019} />);
    expect((screen.getByLabelText("Alan") as HTMLInputElement).value).toBe(
      "2019"
    );
    view.unmount();
    view = render(<Harness field={year} initial={2019} isReadOnly />);
    expect(screen.getByLabelText("Alan").textContent).toBe("2019");
    view.unmount();
    render(
      <Harness
        field={{ kind: "date", label: "Vade" }}
        initial="2026-12-14"
        isReadOnly
      />
    );
    expect(screen.getByLabelText("Alan").textContent).toBe("14.12.2026");
  });

  test("should draw a program's own editor inside the field, with its label and links", () => {
    const renderer: FieldRenderer = ({ control: links, onChange }) => (
      <input
        {...links}
        aria-label="Renk"
        onChange={(event) => onChange(event.target.value)}
      />
    );
    render(
      <Harness field={{ kind: "boolean", label: "A" }} render={renderer} />
    );
    fireEvent.change(screen.getByLabelText("Renk"), {
      target: { value: "kırmızı" },
    });
    expect(value()).toBe("kırmızı");
    expect(screen.queryByRole("switch")).toBeNull();
  });

  test("should search main for a reference, drop a late answer and empty the list on a failure", async () => {
    const answers: ((
      rows: readonly { value: string; label: string }[]
    ) => void)[] = [];
    const failures: ((cause: Error) => void)[] = [];
    const options = vi.fn(
      () =>
        new Promise<readonly { value: string; label: string }[]>(
          (resolve, reject) => {
            answers.push(resolve);
            failures.push(reject);
          }
        )
    );
    render(
      <Harness
        field={{ kind: "ref", label: "A", record: "supplier", display: "name" }}
        initial="s9"
        options={options}
      />
    );
    // 6.0.1: with no name yet the trigger says so; the id is never shown.
    expect(within(control()).getByRole("combobox").textContent).toContain(
      "Yükleniyor…"
    );
    expect(within(control()).getByRole("combobox").textContent).not.toContain(
      "s9"
    );
    // The picker is named by its field's label, its text is the value (U01).
    expect(
      within(control()).getByRole("combobox", { name: "Alan" })
    ).toBeTruthy();
    expect(options).toHaveBeenCalledWith("supplier", "");
    fireEvent.click(within(control()).getByRole("combobox"));
    fireEvent.change(
      screen.getByRole("textbox", { name: RECORD_TEXTS.form.searchChoice }),
      {
        target: { value: "an" },
      }
    );
    await pause(350);
    expect(options).toHaveBeenCalledWith("supplier", "an");
    // The first call answers after the second: it is dropped.
    answers[1]?.([{ value: "s2", label: "Ankara Gıda" }]);
    await flush();
    answers[0]?.([{ value: "s1", label: "Rize Çay" }]);
    failures[0]?.(new Error("late"));
    await flush();
    expect(screen.queryByRole("option", { name: "Rize Çay" })).toBeNull();
    // The open list is ui's portal; the field itself is scanned.
    expect(await violationsInBothThemes(screen.getByRole("main"))).toEqual([]);
    fireEvent.click(screen.getByRole("option", { name: "Ankara Gıda" }));
    expect(value()).toBe("s2");
    fireEvent.click(within(control()).getByRole("combobox"));
    fireEvent.change(
      screen.getByRole("textbox", { name: RECORD_TEXTS.form.searchChoice }),
      { target: { value: "x" } }
    );
    await pause(350);
    failures[2]?.(new Error("Arama yapılamadı."));
    await flush();
    // The chosen one keeps its name among the choices.
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["Ankara Gıda"]);
    // A failure that comes after a newer search is dropped too.
    fireEvent.change(
      screen.getByRole("textbox", { name: RECORD_TEXTS.form.searchChoice }),
      { target: { value: "y" } }
    );
    await pause(350);
    fireEvent.change(
      screen.getByRole("textbox", { name: RECORD_TEXTS.form.searchChoice }),
      { target: { value: "yz" } }
    );
    await pause(350);
    failures[3]?.(new Error("late"));
    answers[4]?.([{ value: "s3", label: "Yozgat Un" }]);
    await flush();
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["Ankara Gıda", "Yozgat Un"]);
  });

  test("should show only its value for a reference without a search", () => {
    let view = render(
      <Harness
        field={{
          kind: "ref",
          label: "A",
          record: "supplier",
          display: "name",
          required: true,
        }}
        initial="s1"
        display="Rize Çay"
      />
    );
    expect(within(control()).getByRole("combobox").textContent).toContain(
      "Rize Çay"
    );
    expect(
      within(control()).queryByRole("button", { name: RECORD_TEXTS.form.clear })
    ).toBeNull();
    view.unmount();
    view = render(
      <Harness
        field={{ kind: "ref", label: "A", record: "supplier", display: "name" }}
        initial=""
      />
    );
    expect(within(control()).getByRole("combobox").textContent).toContain(
      RECORD_TEXTS.form.choose
    );
    view.unmount();
  });
});
