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
    expect(day("Başlangıç").value).toBe("");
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

  test("offers the six by name, and says days of the user's own", () => {
    const change = vi.fn();
    render(<Host onChange={change} />);
    expect(offered()).toEqual([
      "Bugün",
      "Bu ay",
      "Geçen ay",
      "Bu yıl",
      "Geçen yıl",
      "Tümü",
    ]);
    fireEvent.click(named());
    fireEvent.change(day("Başlangıç"), { target: { value: "2026-03-05" } });
    // The other end stays open.
    expect(change).toHaveBeenLastCalledWith({ from: "2026-03-05", to: null });
    fireEvent.change(day("Bitiş"), { target: { value: "2026-04-05" } });
    expect(change).toHaveBeenLastCalledWith({
      from: "2026-03-05",
      to: "2026-04-05",
    });
    expect(named().textContent).toContain("Seçilen tarihler");
    // Choosing what is said already changes nothing.
    change.mockClear();
    choose("Seçilen tarihler");
    expect(change).not.toHaveBeenCalled();
    fireEvent.change(day("Başlangıç"), { target: { value: "" } });
    expect(change).toHaveBeenLastCalledWith({ from: null, to: "2026-04-05" });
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
    fireEvent.change(day("Bitiş"), { target: { value: "" } });
    fireEvent.change(day("Başlangıç"), { target: { value: "" } });
    expect(change).not.toHaveBeenCalled();
  });

  test("says whose days they are when a screen has more than one", () => {
    render(<Host label="Vade" />);
    expect(named("Vade")).toBeTruthy();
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
