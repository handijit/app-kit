import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { EVERY_DAY } from "../../lib/index";
import type { Period } from "../../lib/index";
import { AppKitProvider, PeriodPicker } from "../../lib/react";
import type { PeriodPickerProps } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";

const TODAY = "2026-12-28";

const Host = ({
  onChange,
  first = EVERY_DAY,
  ...props
}: Partial<PeriodPickerProps> & { first?: Period }): ReactElement => {
  const [value, setValue] = useState<Period>(first);
  return (
    <AppKitProvider>
      <main>
        <PeriodPicker
          today={TODAY}
          {...props}
          value={value}
          onChange={(next) => {
            setValue(next);
            onChange?.(next);
          }}
        />
      </main>
    </AppKitProvider>
  );
};

const boxes = (): HTMLElement[] =>
  screen.queryAllByLabelText(/Başlangıç|Bitiş/u);
const named = (name = "Dönem"): HTMLElement =>
  screen.getByRole("combobox", { name });
const offered = (): (string | null)[] => {
  fireEvent.click(named());
  return screen.getAllByRole("option").map((option) => option.textContent);
};
const choose = (name: string): void => {
  fireEvent.click(named());
  fireEvent.click(screen.getByRole("option", { name }));
};
const day = (name: string): HTMLInputElement =>
  screen.getByLabelText<HTMLInputElement>(name);

describe("PeriodPicker", () => {
  test("opens on every day, narrows by name, and goes back in one press", async () => {
    const change = vi.fn();
    render(<Host onChange={change} />);
    expect(named().textContent).toContain("Tümü");
    // The boxes are for days of the user's own alone.
    expect(boxes()).toEqual([]);
    expect(screen.queryByRole("button", { name: "Tümünü göster" })).toBeNull();
    choose("Geçen ay");
    expect(change).toHaveBeenLastCalledWith({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(named().textContent).toContain("Geçen ay");
    expect(await violationsInBothThemes(document.body)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Tümünü göster" }));
    expect(change).toHaveBeenLastCalledWith({ from: null, to: null });
  });

  test("offers the six by name, and days of the user's own", () => {
    const change = vi.fn();
    render(<Host onChange={change} />);
    expect(offered()).toEqual([
      "Bugün",
      "Bu ay",
      "Geçen ay",
      "Bu yıl",
      "Geçen yıl",
      "Tümü",
      "Tarih seç",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "Tarih seç" }));
    // Nothing is narrowed yet: the boxes stand open for it.
    expect(change).not.toHaveBeenCalled();
    expect(day("Başlangıç").value).toBe("");
    fireEvent.change(day("Başlangıç"), { target: { value: "2026-03-05" } });
    // The other end stays open.
    expect(change).toHaveBeenLastCalledWith({ from: "2026-03-05", to: null });
    fireEvent.change(day("Bitiş"), { target: { value: "2026-04-05" } });
    expect(change).toHaveBeenLastCalledWith({
      from: "2026-03-05",
      to: "2026-04-05",
    });
    expect(named().textContent).toContain("Tarih seç");
    fireEvent.change(day("Başlangıç"), { target: { value: "" } });
    expect(change).toHaveBeenLastCalledWith({ from: null, to: "2026-04-05" });
    fireEvent.click(screen.getByRole("button", { name: "Tümünü göster" }));
    expect(change).toHaveBeenLastCalledWith(EVERY_DAY);
    expect(boxes()).toEqual([]);
  });

  test("starts the boxes with the days in view, which keep them open though they have a name", () => {
    render(<Host />);
    choose("Geçen ay");
    choose("Tarih seç");
    expect(day("Başlangıç").value).toBe("2026-11-01");
    expect(day("Bitiş").value).toBe("2026-11-30");
    choose("Bu ay");
    expect(boxes()).toEqual([]);
  });

  test("where every day is not offered an emptied box keeps its day", () => {
    const change = vi.fn();
    render(
      <Host
        onChange={change}
        hasEveryDay={false}
        first={{ from: "2026-12-01", to: TODAY }}
      />
    );
    expect(offered()).not.toContain("Tümü");
    expect(screen.queryByRole("button", { name: "Tümünü göster" })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "Tarih seç" }));
    fireEvent.change(day("Bitiş"), { target: { value: "" } });
    fireEvent.change(day("Başlangıç"), { target: { value: "" } });
    expect(change).not.toHaveBeenCalled();
  });

  test("says whose days they are when a screen has more than one", () => {
    render(<Host label="Vade" />);
    fireEvent.click(named("Vade"));
    fireEvent.click(screen.getByRole("option", { name: "Tarih seç" }));
    expect(day("Vade: Başlangıç")).toBeTruthy();
    expect(day("Vade: Bitiş")).toBeTruthy();
  });

  test("without a day of the program's own it is today's", () => {
    const change = vi.fn();
    render(<Host onChange={change} today={undefined} />);
    choose("Bugün");
    const { from, to } = change.mock.lastCall?.[0] as Period;
    expect(from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(to).toBe(from);
  });
});
