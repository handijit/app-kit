import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import type { KeyBinding } from "../../lib/index";
import { HelpScreen } from "../../lib/react";
import type { HelpTopic } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const PROGRAM = { name: "Stok Takip", version: "2.4.1" };

const BINDINGS: KeyBinding[] = [
  { id: "app.search", shortcut: "Mod+F", label: "Ara", group: "Genel" },
  { id: "app.new", shortcut: "Mod+N", label: "Yeni kayıt", group: "Genel" },
];

const topics = (onOpen: () => void): HelpTopic[] => [
  {
    id: "start",
    title: "İlk adımlar",
    description: "Programı tanıyın.",
    onOpen,
  },
  { id: "sales", title: "Satış", onOpen },
];

describe("HelpScreen", () => {
  test("should title the screen with the program and its version, and nothing more by default", () => {
    renderUi(<HelpScreen program={PROGRAM} />);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Yardım"
    );
    expect(document.querySelector(".hd-page__subtitle")?.textContent).toBe(
      "Stok Takip · Sürüm 2.4.1"
    );
    expect(document.querySelector(".hd-page--scroll")).not.toBeNull();
    expect(document.querySelector(".hd-help")?.childElementCount).toBe(0);
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("should list the guides and open one", () => {
    const onOpen = vi.fn();
    renderUi(<HelpScreen program={PROGRAM} topics={topics(onOpen)} />);
    const guides = screen.getByRole("region", { name: "Kılavuzlar" });
    const buttons = within(guides).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "İlk adımlarProgramı tanıyın.",
      "Satış",
    ]);
    fireEvent.click(buttons[1] as HTMLElement);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  test("should show the keyboard map", () => {
    renderUi(<HelpScreen program={PROGRAM} bindings={BINDINGS} />);
    const shortcuts = screen.getByRole("region", {
      name: "Klavye kısayolları",
    });
    expect(shortcuts.textContent).toContain("Yeni kayıt");
    expect(shortcuts.textContent).toContain("Ara");
  });

  test("should say how to reach support, with what the program gives", () => {
    const view = renderUi(
      <HelpScreen
        program={PROGRAM}
        support={{
          email: "destek@handijit.com",
          phone: "0850 000 00 00",
          hours: "Hafta içi 09.00–18.00",
        }}
      />
    );
    const terms = (): string[] =>
      within(screen.getByRole("region", { name: "Destek" }))
        .getAllByRole("term")
        .map((term) => term.textContent ?? "");
    expect(terms()).toEqual(["E-posta", "Telefon", "Çalışma saatleri"]);
    expect(
      within(screen.getByRole("region", { name: "Destek" }))
        .getAllByRole("definition")
        .map((value) => value.textContent)
    ).toEqual([
      "destek@handijit.com",
      "0850 000 00 00",
      "Hafta içi 09.00–18.00",
    ]);
    view.rerender(
      <HelpScreen program={PROGRAM} support={{ phone: "0850 000 00 00" }} />
    );
    expect(terms()).toEqual(["Telefon"]);
    view.rerender(<HelpScreen program={PROGRAM} support={{}} />);
    expect(
      within(screen.getByRole("region", { name: "Destek" })).queryAllByRole(
        "term"
      )
    ).toEqual([]);
  });

  test("should start the tour again", () => {
    const onStartTour = vi.fn();
    renderUi(<HelpScreen program={PROGRAM} onStartTour={onStartTour} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Tanıtım turunu başlat" })
    );
    expect(onStartTour).toHaveBeenCalledTimes(1);
  });

  test("should make the diagnostics bundle", async () => {
    const onCreateDiagnostics = vi.fn(() => Promise.resolve("/tmp/a.zip"));
    renderUi(
      <HelpScreen program={PROGRAM} onCreateDiagnostics={onCreateDiagnostics} />
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Tanılama paketi oluştur" })
      );
      await Promise.resolve();
    });
    expect(onCreateDiagnostics).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe(
      "Tanılama paketi kaydedildi: /tmp/a.zip"
    );
  });

  test.each([
    ["bare", {}],
    [
      "with every part",
      {
        topics: topics(() => undefined),
        bindings: BINDINGS,
        support: { email: "destek@handijit.com", phone: "0850 000 00 00" },
        onStartTour: () => undefined,
        onCreateDiagnostics: () => Promise.resolve(null),
      },
    ],
  ])("should pass axe in both themes %s", async (_, props) => {
    renderUi(
      <main>
        <HelpScreen program={PROGRAM} {...props} />
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
