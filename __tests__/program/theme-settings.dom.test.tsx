import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const theme = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  tell: null as ((state: { preference: string }) => void) | null,
  stop: vi.fn(),
}));
vi.mock("@handijitcom/electron/renderer", () => ({
  getTheme: theme.get,
  setThemePreference: theme.set,
  onThemeChange: (listener: typeof theme.tell) => {
    theme.tell = listener;
    return theme.stop;
  },
}));

import { THEME_TEXTS, ThemeSettings } from "../../lib/program-react";
import { violationsInBothThemes } from "../support/dom";
import { programWith, renderProgram } from "./engine-support";

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};
const option = (name: string): HTMLElement =>
  screen.getByRole("radio", { name });
const chosen = (): string[] =>
  screen
    .getAllByRole("radio")
    .filter((radio) => radio.getAttribute("aria-checked") === "true")
    .map((radio) => radio.textContent);
const open = async () => {
  const view = renderProgram(programWith({}), <ThemeSettings />);
  await settle();
  return view;
};

beforeEach(() => {
  vi.clearAllMocks();
  theme.get.mockResolvedValue({ preference: "light", resolved: "light" });
  theme.set.mockResolvedValue({ preference: "dark", resolved: "dark" });
});

describe("Tema", () => {
  test("shows the kept theme and applies another at once", async () => {
    await open();
    expect(
      screen.getAllByRole("radio").map((each) => each.textContent)
    ).toEqual(["Açık", "Koyu", "Sistem"]);
    expect(chosen()).toEqual(["Açık"]);
    expect(screen.getByText(THEME_TEXTS.hint)).toBeTruthy();
    fireEvent.click(option("Koyu"));
    await settle();
    expect(theme.set).toHaveBeenCalledWith("dark");
    expect(chosen()).toEqual(["Koyu"]);
    expect(await violationsInBothThemes(document.body)).toEqual([]);
    fireEvent.click(option("Sistem"));
    await settle();
    expect(theme.set).toHaveBeenLastCalledWith("system");
    expect(screen.getByText(THEME_TEXTS.system)).toBeTruthy();
  });

  test("goes back when it was not kept, and says so", async () => {
    theme.set.mockRejectedValue(new Error("x"));
    await open();
    fireEvent.click(option("Koyu"));
    await settle();
    expect(chosen()).toEqual(["Açık"]);
    expect(screen.getByText(THEME_TEXTS.failed)).toBeTruthy();
  });

  test("follows another window's choice, which an older answer does not undo", async () => {
    let answer!: (state: { preference: string }) => void;
    theme.get.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const { unmount } = await open();
    expect(chosen()).toEqual([]);
    act(() => theme.tell?.({ preference: "dark" }));
    expect(chosen()).toEqual(["Koyu"]);
    answer({ preference: "light" });
    await settle();
    expect(chosen()).toEqual(["Koyu"]);
    unmount();
    expect(theme.stop).toHaveBeenCalledTimes(1);
  });

  test("a theme that cannot be read marks none, and one may still be chosen", async () => {
    theme.get.mockRejectedValue(new Error("x"));
    await open();
    expect(chosen()).toEqual([]);
    fireEvent.click(option("Açık"));
    await settle();
    expect(theme.set).toHaveBeenCalledWith("light");
  });
});
