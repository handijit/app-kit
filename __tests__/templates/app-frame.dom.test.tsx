import { fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  AppShell,
  NavigationProvider,
  SHELL_MENU_LIMIT,
  useNavigation,
} from "../../lib/react";
import type { ShellMenu, ShellNavItem } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "../react-screens/ui";
import { expectNoDeadButtons, expectNoRawKeys } from "./guards";

type Route = { view: string };

const item = (id: string, feature?: string): ShellNavItem<Route> => ({
  id,
  label: `Bölüm ${id}`,
  route: { view: id },
  feature,
});

const MENU = [
  item("today"),
  item("orders"),
  item("plan", "appointments"),
] as const;

const Probe = (): ReactElement => {
  const { route } = useNavigation<Route>();
  return <p data-testid="route">{route.view}</p>;
};

const frame = (props: {
  initial?: Route;
  onOpenHelp?: () => void;
  enabledFeatures?: readonly string[];
  withSettings?: boolean;
}): ReactElement => (
  <NavigationProvider<Route> initial={props.initial ?? { view: "today" }}>
    <AppShell<Route>
      brand={{ name: "Oto Servis", logo: <span>logo</span> }}
      items={MENU}
      settings={
        props.withSettings === false
          ? undefined
          : {
              id: "settings",
              route: { view: "settings" },
              matches: ["features"],
            }
      }
      onOpenHelp={props.onOpenHelp}
      enabledFeatures={props.enabledFeatures}
      toasts={false}
    >
      <Probe />
    </AppShell>
  </NavigationProvider>
);

describe("AppShell (1.8): eight work items, Settings and Help at the foot", () => {
  test("draws the work items, Settings and Help; Help and F1 open the help panel", async () => {
    const help = vi.fn();
    renderUi(frame({ onOpenHelp: help, enabledFeatures: ["appointments"] }));

    expect(screen.getByRole("link", { name: "Bölüm plan" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Ayarlar" }));
    expect(screen.getByTestId("route").textContent).toBe("settings");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Ayarlar"
    );
    fireEvent.click(screen.getByRole("link", { name: "Yardım" }));
    fireEvent.keyDown(window, { key: "F1" });
    expect(help).toHaveBeenCalledTimes(2);
    fireEvent(
      screen.getByRole("link", { name: "Yardım" }),
      new MouseEvent("auxclick", { bubbles: true, cancelable: true })
    );
    expectNoRawKeys();
    expectNoDeadButtons(document.body, help);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("hides a feature's items while it is off, and a settings route matched by another view", () => {
    renderUi(frame({ initial: { view: "features" }, enabledFeatures: [] }));

    expect(screen.queryByRole("link", { name: "Bölüm plan" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Ayarlar" }).getAttribute("aria-current")
    ).toBe("page");
    fireEvent.keyDown(window, { key: "F1" });
    expect(screen.queryByRole("link", { name: "Yardım" })).toBeNull();
  });

  test("shows every item when no feature list is given and draws no foot without Settings or Help", () => {
    renderUi(frame({ withSettings: false }));

    expect(screen.getByRole("link", { name: "Bölüm plan" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ayarlar" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Bölüm today"
    );
  });

  test("a named settings entry without other views is current on its own route only", () => {
    renderUi(
      <NavigationProvider<Route> initial={{ view: "today" }}>
        <AppShell<Route>
          brand={{ name: "Oto Servis" }}
          items={MENU}
          settings={{
            id: "options",
            label: "Seçenekler",
            route: { view: "options" },
          }}
          toasts={false}
        >
          <Probe />
        </AppShell>
      </NavigationProvider>
    );

    expect(
      screen
        .getByRole("link", { name: "Seçenekler" })
        .getAttribute("aria-current")
    ).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Seçenekler" }));
    expect(
      screen
        .getByRole("link", { name: "Seçenekler" })
        .getAttribute("aria-current")
    ).toBe("page");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Seçenekler"
    );
  });

  test("an unknown screen falls back to the program's name", () => {
    renderUi(frame({ initial: { view: "elsewhere" }, withSettings: false }));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Oto Servis"
    );
  });

  test("the menu type stops at eight items", () => {
    const eight: ShellMenu<ShellNavItem<Route>> = [
      item("1"),
      item("2"),
      item("3"),
      item("4"),
      item("5"),
      item("6"),
      item("7"),
      item("8"),
    ];
    // @ts-expect-error a ninth work item is a type error (TASARIM §2)
    const nine: ShellMenu<ShellNavItem<Route>> = [...eight, item("9")];

    expect(eight).toHaveLength(SHELL_MENU_LIMIT);
    expect(nine).toHaveLength(9);
  });
});
