import { fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { AppShell, NavigationProvider, useNavigation } from "../../lib/react";
import type { ShellNavItem } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "../react-screens/ui";
import { expectNoDeadButtons, expectNoRawKeys } from "./guards";

type Route = { view: string };

const item = (id: string): ShellNavItem<Route> => ({
  id,
  label: `Bölüm ${id}`,
  route: { view: id },
});

const MENU = [item("today"), item("orders"), item("plan")] as const;

const Probe = (): ReactElement => {
  const { route } = useNavigation<Route>();
  return <p data-testid="route">{route.view}</p>;
};

const frame = (props: {
  initial?: Route;
  onOpenHelp?: () => void;
  menu?: readonly ShellNavItem<Route>[];
  withSettings?: boolean;
}): ReactElement => (
  <NavigationProvider<Route> initial={props.initial ?? { view: "today" }}>
    <AppShell<Route>
      brand={{ name: "Oto Servis", logo: <span>logo</span> }}
      items={props.menu ?? MENU}
      settings={
        props.withSettings === false
          ? undefined
          : {
              id: "settings",
              route: { view: "settings" },
              matches: ["company"],
            }
      }
      onOpenHelp={props.onOpenHelp}
      toasts={false}
    >
      <Probe />
    </AppShell>
  </NavigationProvider>
);

describe("AppShell: the work items, Settings and Help at the foot", () => {
  test("draws the work items, Settings and Help; Help and F1 open the help panel", async () => {
    const help = vi.fn();
    renderUi(frame({ onOpenHelp: help }));

    expect(screen.getByRole("link", { name: "Bölüm plan" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Ayarlar" }));
    expect(screen.getByTestId("route").textContent).toBe("settings");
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

  test("marks Ayarlar on a settings route matched by another view", () => {
    renderUi(frame({ initial: { view: "company" } }));

    expect(
      screen.getByRole("link", { name: "Ayarlar" }).getAttribute("aria-current")
    ).toBe("page");
    fireEvent.keyDown(window, { key: "F1" });
    expect(screen.queryByRole("link", { name: "Yardım" })).toBeNull();
  });

  test("shows every item and draws no foot without Settings or Help", () => {
    renderUi(frame({ withSettings: false }));

    expect(screen.getByRole("link", { name: "Bölüm plan" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ayarlar" })).toBeNull();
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
  });

  test("an unknown screen marks no item", () => {
    renderUi(frame({ initial: { view: "elsewhere" }, withSettings: false }));

    expect(document.querySelector('[aria-current="page"]')).toBeNull();
  });

  // 4.0 (TASARIM §2, ORTAK §8): no menu limit and no feature switches. Every item a program gives
  // is drawn; when they do not fit, ui's navigation scrolls inside the sidebar while Ayarlar,
  // Yardım and the foot's box stay pinned in the sidebar's foot.
  test("draws every item of a long menu, with Ayarlar and Yardım apart in the foot", () => {
    const menu = Array.from({ length: 20 }, (_, index) =>
      item(String(index + 1))
    );
    renderUi(frame({ menu, onOpenHelp: vi.fn() }));

    const work = screen.getByRole("link", { name: "Bölüm 20" });
    const settings = screen.getByRole("link", { name: "Ayarlar" });
    const help = screen.getByRole("link", { name: "Yardım" });
    expect(
      screen
        .getAllByRole("link")
        .filter((link) => link.textContent?.startsWith("Bölüm"))
    ).toHaveLength(20);
    const foot = document.querySelector(".hd-app-shell__foot");
    expect(foot?.contains(settings)).toBe(true);
    expect(foot?.contains(help)).toBe(true);
    expect(foot?.contains(work)).toBe(false);
  });

  test("takes no feature list: an item has no feature to hide it", () => {
    const keys: (keyof ShellNavItem<Route>)[] = ["id", "label", "route"];
    // @ts-expect-error 4.0: items have no `feature`
    const withFeature: ShellNavItem<Route> = { ...item("x"), feature: "y" };
    expect(keys).not.toContain("feature");
    expect(withFeature.id).toBe("x");
  });
});
