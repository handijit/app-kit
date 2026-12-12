import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import type { KeyBinding } from "../../lib/index";
import { AppKitProvider, KeyboardMap } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderInMain } from "./support";

const BINDINGS: KeyBinding[] = [
  { id: "search", shortcut: "Mod+K", label: "Komut ara" },
  {
    id: "wizard.next",
    shortcut: "Alt+ArrowRight",
    label: "İleri",
    group: "Sihirbaz",
  },
  {
    id: "wizard.back",
    shortcut: "Alt+ArrowLeft",
    label: "Geri",
    group: "Sihirbaz",
  },
];

const rowOf = (label: string): HTMLElement =>
  screen.getByText(label, { selector: "dt" }).parentElement as HTMLElement;

const keysOf = (label: string): string[] =>
  [...rowOf(label).querySelectorAll("dd kbd kbd")].map(
    (kbd) => kbd.textContent ?? ""
  );

describe("KeyboardMap", () => {
  test("should list the bindings under their groups with this platform's keys", async () => {
    renderInMain(<KeyboardMap bindings={BINDINGS} platform="windows" />);
    const global = screen.getByRole("region", { name: "Her ekranda" });
    const wizard = screen.getByRole("region", { name: "Sihirbaz" });
    expect(within(global).getByRole("heading").textContent).toBe("Her ekranda");
    expect(
      [...wizard.querySelectorAll("dt")].map((dt) => dt.textContent)
    ).toEqual(["İleri", "Geri"]);
    expect(keysOf("Komut ara")).toEqual(["Ctrl", "K"]);
    expect(rowOf("Komut ara").hasAttribute("data-conflict")).toBe(false);
    expect(
      screen.getByRole("searchbox", { name: "Kısayol ara" })
    ).not.toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should write the keys for a Mac", () => {
    renderInMain(<KeyboardMap bindings={BINDINGS} platform="mac" />);
    expect(keysOf("Komut ara")).toEqual(["⌘", "K"]);
    expect(keysOf("İleri")).toEqual(["⌥", "→"]);
  });

  test("should write the keys for this window's platform by default", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)"
    );
    renderInMain(<KeyboardMap bindings={BINDINGS} />);
    expect(keysOf("Komut ara")).toEqual(["⌘", "K"]);
  });

  test("should mark two bindings on one key and a key the system keeps", async () => {
    renderInMain(
      <KeyboardMap
        platform="windows"
        bindings={[
          { id: "save", shortcut: "Mod+S", label: "Kaydet" },
          { id: "send", shortcut: "Ctrl+S", label: "Gönder" },
          { id: "redo", shortcut: "Mod+Y", label: "Yinele", group: "Belge" },
          { id: "copy", shortcut: "Ctrl+C", label: "Kopyala", scope: "grid" },
          {
            id: "copyRow",
            shortcut: "Mod+C",
            label: "Satırı kopyala",
            scope: "grid",
          },
        ]}
      />
    );
    expect(rowOf("Kaydet").getAttribute("data-conflict")).toBe("");
    expect(rowOf("Kaydet").querySelector(".hd-keymap__note")?.textContent).toBe(
      "Aynı tuş: Gönder"
    );
    expect(rowOf("Gönder").querySelector(".hd-keymap__note")?.textContent).toBe(
      "Aynı tuş: Kaydet"
    );
    expect(rowOf("Yinele").querySelector(".hd-keymap__note")?.textContent).toBe(
      "Sistemin kısayoluyla çakışıyor (Yinele)"
    );
    expect(
      rowOf("Satırı kopyala").querySelector(".hd-keymap__note")?.textContent
    ).toBe("Aynı tuş: Kopyala · Sistemin kısayoluyla çakışıyor (Kopyala)");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should filter by label, group and shortcut, folding Turkish letters", async () => {
    renderInMain(<KeyboardMap bindings={BINDINGS} platform="windows" />);
    const search = screen.getByRole("searchbox", { name: "Kısayol ara" });
    fireEvent.change(search, { target: { value: "ILERI" } });
    expect(
      [...document.querySelectorAll("dt")].map((dt) => dt.textContent)
    ).toEqual(["İleri"]);
    expect(screen.queryByRole("region", { name: "Her ekranda" })).toBeNull();
    fireEvent.change(search, { target: { value: "sihirbaz" } });
    expect(document.querySelectorAll("dt").length).toBe(2);
    fireEvent.change(search, { target: { value: "mod+k" } });
    expect(
      [...document.querySelectorAll("dt")].map((dt) => dt.textContent)
    ).toEqual(["Komut ara"]);
    fireEvent.change(search, { target: { value: "yazdır" } });
    expect(document.querySelectorAll("dt").length).toBe(0);
    expect(screen.getByText("Eşleşen kısayol yok").textContent).toBe(
      "Eşleşen kısayol yok"
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.change(search, { target: { value: "" } });
    expect(document.querySelectorAll("dt").length).toBe(3);
  });

  test("should draw no search box when not searchable", () => {
    renderInMain(
      <KeyboardMap
        bindings={BINDINGS}
        platform="windows"
        isSearchable={false}
      />
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(document.querySelectorAll("dt").length).toBe(3);
  });

  test("should say so when there is no binding", () => {
    renderInMain(<KeyboardMap bindings={[]} platform="windows" />);
    expect(screen.getByText("Eşleşen kısayol yok").textContent).toBe(
      "Eşleşen kısayol yok"
    );
  });

  test("should speak the provider's words", () => {
    renderInMain(
      <AppKitProvider
        labels={{
          keymap: {
            global: "Everywhere",
            search: "Find a shortcut",
            conflict: (others) => `Same key: ${others}`,
          },
        }}
      >
        <KeyboardMap
          platform="windows"
          bindings={[
            { id: "a", shortcut: "F2", label: "Rename" },
            { id: "b", shortcut: "F2", label: "Edit" },
          ]}
        />
      </AppKitProvider>
    );
    expect(screen.getByRole("region", { name: "Everywhere" })).not.toBeNull();
    expect(
      screen.getByRole("searchbox", { name: "Find a shortcut" })
    ).not.toBeNull();
    expect(rowOf("Rename").querySelector(".hd-keymap__note")?.textContent).toBe(
      "Same key: Edit"
    );
  });
});
