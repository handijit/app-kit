import { fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { Gear, People } from "react-bootstrap-icons";
import { describe, expect, test, vi } from "vitest";

import { SettingsBlock, SettingsGroup, SettingsRow } from "../../lib/react";
import { SettingsLayout } from "../../lib/react/settings/settings-layout";
import type { SettingsSection } from "../../lib/react/settings/settings-layout";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

type Id = "general" | "users" | "backup";

const SECTIONS: SettingsSection<Id>[] = [
  { id: "general", label: "Genel", icon: <Gear />, tourId: "settings-general" },
  { id: "users", label: "Kullanıcılar", icon: <People /> },
  { id: "backup", label: "Yedekleme" },
];

/** A settings screen that keeps its section, as a program keeps it in its route. */
const Screen = ({
  initial = "general",
  onSelect,
}: {
  initial?: Id;
  onSelect?: (id: Id) => void;
}): ReactElement => {
  const [current, setCurrent] = useState<Id>(initial);
  return (
    <SettingsLayout<Id>
      sections={SECTIONS}
      current={current}
      onSelect={(id) => {
        onSelect?.(id);
        setCurrent(id);
      }}
      aside={<p>Sürüm 1.0.0</p>}
    >
      <SettingsGroup title="Firma">
        <SettingsRow label="Unvan" hint="Faturalarda görünür.">
          <input aria-label="Unvan" />
        </SettingsRow>
        <SettingsRow label="Vergi no" />
        <SettingsBlock>
          <p>Firma bilgileri bu bilgisayarda tutulur.</p>
        </SettingsBlock>
      </SettingsGroup>
    </SettingsLayout>
  );
};

const nav = (): HTMLElement =>
  screen.getByRole("navigation", { name: "Ayar bölümleri" });

const sectionButton = (name: string): HTMLElement =>
  within(nav()).getByRole("button", { name });

describe("SettingsLayout", () => {
  test("should list the sections and name the region after the current one", () => {
    renderUi(<Screen initial="users" />);
    const buttons = within(nav()).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Genel",
      "Kullanıcılar",
      "Yedekleme",
    ]);
    expect(
      buttons.map((button) => button.getAttribute("aria-current"))
    ).toEqual([null, "page", null]);
    expect(buttons[0]?.getAttribute("data-tour")).toBe("settings-general");
    expect(buttons[0]?.querySelector(".hd-settings__icon")).not.toBeNull();
    expect(buttons[2]?.querySelector(".hd-settings__icon")).toBeNull();
    expect(screen.getByRole("region", { name: "Kullanıcılar" }).className).toBe(
      "hd-settings__content"
    );
    expect(document.querySelector(".hd-settings__aside")?.textContent).toBe(
      "Sürüm 1.0.0"
    );
  });

  test("should show another section on a click", () => {
    const onSelect = vi.fn();
    renderUi(<Screen onSelect={onSelect} />);
    fireEvent.click(sectionButton("Yedekleme"));
    expect(onSelect).toHaveBeenCalledWith("backup");
    expect(screen.getByRole("region", { name: "Yedekleme" }).tagName).toBe(
      "DIV"
    );
  });

  test.each([
    ["ArrowDown", "general", "users"],
    ["ArrowDown", "backup", "backup"],
    ["ArrowUp", "users", "general"],
    ["ArrowUp", "general", "general"],
    ["Home", "backup", "general"],
    ["End", "general", "backup"],
  ] as const)(
    "should move on %s from %s to %s and focus it",
    (key, from, to) => {
      const onSelect = vi.fn();
      renderUi(<Screen initial={from} onSelect={onSelect} />);
      const taken = !fireEvent.keyDown(
        within(nav()).getAllByRole("button")[0] as HTMLElement,
        { key }
      );
      expect(taken).toBe(true);
      expect(onSelect).toHaveBeenCalledWith(to);
      expect(document.activeElement?.getAttribute("data-section")).toBe(to);
    }
  );

  test("should leave other keys alone", () => {
    const onSelect = vi.fn();
    renderUi(<Screen onSelect={onSelect} />);
    expect(fireEvent.keyDown(sectionButton("Genel"), { key: "Enter" })).toBe(
      true
    );
    expect(fireEvent.keyDown(sectionButton("Genel"), { key: "x" })).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("should fall back to the first section for an unknown id and step from before it", () => {
    const onSelect = vi.fn();
    renderUi(
      <SettingsLayout<string>
        sections={SECTIONS}
        current="gone"
        onSelect={onSelect}
        label="Ayarlar"
      >
        <p>içerik</p>
      </SettingsLayout>
    );
    expect(screen.getByRole("region", { name: "Genel" }).textContent).toBe(
      "içerik"
    );
    const list = screen.getByRole("navigation", { name: "Ayarlar" });
    expect(
      within(list)
        .getAllByRole("button")
        .every((button) => button.getAttribute("aria-current") === null)
    ).toBe(true);
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(onSelect).toHaveBeenCalledWith("general");
    expect(document.querySelector(".hd-settings__aside")).toBeNull();
  });

  test("should draw an unnamed region without sections", () => {
    const onSelect = vi.fn();
    renderUi(
      <SettingsLayout<string> sections={[]} current="x" onSelect={onSelect}>
        <p>içerik</p>
      </SettingsLayout>
    );
    const content = document.querySelector(".hd-settings__content");
    expect(content?.getAttribute("aria-label")).toBeNull();
    fireEvent.keyDown(nav(), { key: "Home" });
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("should pass axe in both themes", async () => {
    renderUi(
      <main>
        <Screen />
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("SettingsGroup", () => {
  test("should name its box by its heading", () => {
    renderUi(
      <SettingsGroup title="Yedekleme">
        <SettingsBlock>Son yedek dün</SettingsBlock>
      </SettingsGroup>
    );
    const group = screen.getByRole("region", { name: "Yedekleme" });
    expect(within(group).getByRole("heading", { level: 2 }).textContent).toBe(
      "Yedekleme"
    );
    expect(group.querySelector(".hd-settings-group__box")?.textContent).toBe(
      "Son yedek dün"
    );
  });

  test("should pass axe in both themes", async () => {
    renderUi(
      <main>
        <SettingsGroup title="Firma">
          <SettingsRow label="Unvan" hint="Faturalarda görünür.">
            <input aria-label="Unvan" />
          </SettingsRow>
        </SettingsGroup>
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("SettingsRow", () => {
  test("should draw the label, the hint and the control", () => {
    renderUi(
      <SettingsRow label="Unvan" hint="Faturalarda görünür.">
        <button type="button">Değiştir</button>
      </SettingsRow>
    );
    expect(document.querySelector(".hd-settings-row__label")?.textContent).toBe(
      "Unvan"
    );
    expect(document.querySelector(".hd-settings-row__hint")?.textContent).toBe(
      "Faturalarda görünür."
    );
    expect(
      document.querySelector(".hd-settings-row__control")?.textContent
    ).toBe("Değiştir");
  });

  test("should draw the label alone", () => {
    renderUi(<SettingsRow label="Vergi no" />);
    expect(document.querySelector(".hd-settings-row")?.textContent).toBe(
      "Vergi no"
    );
    expect(document.querySelector(".hd-settings-row__hint")).toBeNull();
    expect(document.querySelector(".hd-settings-row__control")).toBeNull();
  });

  test("should pass axe in both themes", async () => {
    renderUi(
      <main>
        <SettingsRow label="Vergi no" />
      </main>
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("SettingsBlock", () => {
  test("should pad free content like a row", async () => {
    renderUi(
      <main>
        <SettingsBlock>
          <p>Firma bilgileri bu bilgisayarda tutulur.</p>
        </SettingsBlock>
      </main>
    );
    expect(document.querySelector(".hd-settings-block")?.textContent).toBe(
      "Firma bilgileri bu bilgisayarda tutulur."
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
