import { describe, expect, test } from "vitest";

import {
  findShortcutConflicts,
  formatShortcut,
  matchesShortcut,
  parseShortcut,
  RESERVED_SHORTCUTS,
  shortcutKeys,
} from "@handijitcom/app-kit";
import type { ShortcutEvent } from "@handijitcom/app-kit";

const NONE = {
  key: "",
  mod: false,
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
};

const press = (
  key: string,
  rest: Partial<ShortcutEvent> = {}
): ShortcutEvent => ({
  key,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...rest,
});

describe("parseShortcut", () => {
  test("should read the modifiers and the key", () => {
    expect(parseShortcut("Mod+Shift+Enter")).toEqual({
      ...NONE,
      key: "Enter",
      mod: true,
      shift: true,
    });
    expect(parseShortcut("Ctrl+Alt+Meta+S")).toEqual({
      ...NONE,
      key: "s",
      ctrl: true,
      alt: true,
      meta: true,
    });
    expect(parseShortcut("control+option+cmd+x")).toEqual({
      ...NONE,
      key: "x",
      ctrl: true,
      alt: true,
      meta: true,
    });
    expect(parseShortcut("F9")).toEqual({ ...NONE, key: "F9" });
    expect(parseShortcut("?")).toEqual({ ...NONE, key: "?" });
  });

  test("should read the plus key", () => {
    expect(parseShortcut("+")).toEqual({ ...NONE, key: "+" });
    expect(parseShortcut("Mod++")).toEqual({ ...NONE, key: "+", mod: true });
    expect(parseShortcut("Ctrl+Shift++")).toEqual({
      ...NONE,
      key: "+",
      ctrl: true,
      shift: true,
    });
  });

  test("should throw a RangeError for a shortcut without a key", () => {
    expect(() => parseShortcut("")).toThrow('A shortcut needs a key: ""');
  });

  test("should throw a RangeError for an unknown modifier", () => {
    expect(() => parseShortcut("Hyper+S")).toThrow(
      'Unknown modifier "Hyper" in "Hyper+S"'
    );
    expect(() => parseShortcut("Ctrl++S")).toThrow(RangeError);
  });
});

describe("matchesShortcut", () => {
  test("should resolve Mod to ⌘ on a Mac and Ctrl elsewhere", () => {
    expect(matchesShortcut(press("s", { metaKey: true }), "Mod+S", "mac")).toBe(
      true
    );
    expect(matchesShortcut(press("s", { ctrlKey: true }), "Mod+S", "mac")).toBe(
      false
    );
    expect(
      matchesShortcut(press("s", { ctrlKey: true }), "Mod+S", "windows")
    ).toBe(true);
    expect(
      matchesShortcut(press("s", { ctrlKey: true }), "Mod+S", "other")
    ).toBe(true);
    expect(
      matchesShortcut(press("s", { metaKey: true }), "Mod+S", "windows")
    ).toBe(false);
  });

  test("should match a letter in either case", () => {
    expect(
      matchesShortcut(press("S", { ctrlKey: true }), "Ctrl+s", "windows")
    ).toBe(true);
  });

  test("should match a letter by its key's position", () => {
    expect(
      matchesShortcut(
        press("ß", { altKey: true, code: "KeyS" }),
        "Alt+S",
        "mac"
      )
    ).toBe(true);
    expect(
      matchesShortcut(
        press("ß", { altKey: true, code: "KeyD" }),
        "Alt+S",
        "mac"
      )
    ).toBe(false);
    expect(
      matchesShortcut(press("x", { code: "Digit1" }), "1", "windows")
    ).toBe(false);
  });

  test("should refuse a different key or different modifiers", () => {
    expect(matchesShortcut(press("a"), "B", "windows")).toBe(false);
    expect(matchesShortcut(press("a", { altKey: true }), "A", "windows")).toBe(
      false
    );
    expect(matchesShortcut(press("a"), "Alt+A", "windows")).toBe(false);
    expect(
      matchesShortcut(
        press("a", { ctrlKey: true, metaKey: true }),
        "Ctrl+A",
        "mac"
      )
    ).toBe(false);
  });

  test("should require Shift when the shortcut names it", () => {
    expect(
      matchesShortcut(
        press("Enter", { ctrlKey: true, shiftKey: true }),
        "Mod+Shift+Enter",
        "windows"
      )
    ).toBe(true);
    expect(
      matchesShortcut(
        press("Enter", { ctrlKey: true }),
        "Mod+Shift+Enter",
        "windows"
      )
    ).toBe(false);
  });

  test("should refuse Shift on a key that is not printable", () => {
    expect(
      matchesShortcut(
        press("Enter", { ctrlKey: true, shiftKey: true }),
        "Mod+Enter",
        "windows"
      )
    ).toBe(false);
    expect(
      matchesShortcut(press("Enter", { ctrlKey: true }), "Mod+Enter", "windows")
    ).toBe(true);
  });

  test("should accept Shift on a printable character, as typed", () => {
    expect(
      matchesShortcut(press("?", { shiftKey: true }), "?", "windows")
    ).toBe(true);
    expect(matchesShortcut(press("?"), "?", "mac")).toBe(true);
  });
});

describe("shortcutKeys and formatShortcut", () => {
  test("should draw a Mac shortcut with its symbols", () => {
    expect(shortcutKeys("Mod+Shift+Enter", "mac")).toEqual(["⇧", "⌘", "Enter"]);
    expect(shortcutKeys("Ctrl+Alt+Shift+Meta+a", "mac")).toEqual([
      "⌃",
      "⌥",
      "⇧",
      "⌘",
      "A",
    ]);
    expect(formatShortcut("Mod+Shift+Enter", "mac")).toBe("⇧⌘Enter");
  });

  test("should spell out a shortcut elsewhere", () => {
    expect(shortcutKeys("Ctrl+Alt+Shift+Meta+a", "windows")).toEqual([
      "Ctrl",
      "Alt",
      "Shift",
      "Win",
      "A",
    ]);
    expect(formatShortcut("Mod+Shift+Enter", "windows")).toBe(
      "Ctrl+Shift+Enter"
    );
    expect(formatShortcut("Mod++", "other")).toBe("Ctrl++");
  });

  test("should name the special keys", () => {
    expect(formatShortcut("Escape", "windows")).toBe("Esc");
    expect(formatShortcut("Alt+ArrowLeft", "windows")).toBe("Alt+←");
    expect(formatShortcut("ArrowRight", "mac")).toBe("→");
    expect(formatShortcut("ArrowUp", "mac")).toBe("↑");
    expect(formatShortcut("ArrowDown", "mac")).toBe("↓");
    expect(formatShortcut("Backspace", "mac")).toBe("⌫");
    expect(formatShortcut("Delete", "windows")).toBe("Del");
    expect(formatShortcut("PageUp", "windows")).toBe("PgUp");
    expect(formatShortcut("PageDown", "windows")).toBe("PgDn");
    expect(formatShortcut(" ", "windows")).toBe("Boşluk");
    expect(formatShortcut("F9", "windows")).toBe("F9");
    expect(formatShortcut("Home", "windows")).toBe("Home");
  });
});

describe("findShortcutConflicts", () => {
  test("should find two bindings on one shortcut in one scope", () => {
    expect(
      findShortcutConflicts(
        [
          { id: "a", shortcut: "Mod+K", label: "A", scope: "sales" },
          { id: "b", shortcut: "ctrl+k", label: "B", scope: "sales" },
          { id: "c", shortcut: "Mod+K", label: "C", scope: "stock" },
        ],
        "windows"
      )
    ).toEqual([{ shortcut: "Ctrl+K", ids: ["a", "b"], reserved: null }]);
  });

  test("should find a global binding clashing with any scope", () => {
    expect(
      findShortcutConflicts(
        [
          { id: "a", shortcut: "F9", label: "A", scope: "sales" },
          { id: "g", shortcut: "F9", label: "G" },
        ],
        "windows"
      )
    ).toEqual([{ shortcut: "F9", ids: ["a", "g"], reserved: null }]);
    expect(
      findShortcutConflicts(
        [
          { id: "g", shortcut: "F9", label: "G", scope: "global" },
          { id: "a", shortcut: "F9", label: "A", scope: "sales" },
        ],
        "windows"
      )
    ).toEqual([{ shortcut: "F9", ids: ["g", "a"], reserved: null }]);
    expect(
      findShortcutConflicts(
        [
          { id: "g", shortcut: "F9", label: "G" },
          { id: "h", shortcut: "F9", label: "H" },
        ],
        "mac"
      )
    ).toEqual([{ shortcut: "F9", ids: ["g", "h"], reserved: null }]);
  });

  test("should leave bindings in different scopes alone", () => {
    expect(
      findShortcutConflicts(
        [
          { id: "a", shortcut: "Mod+K", label: "A", scope: "sales" },
          { id: "b", shortcut: "Mod+K", label: "B", scope: "stock" },
          { id: "c", shortcut: "Mod+J", label: "C" },
        ],
        "mac"
      )
    ).toEqual([]);
    expect(findShortcutConflicts([], "mac")).toEqual([]);
  });

  test("should find a shortcut the system keeps, per platform", () => {
    const bindings = [
      { id: "copy", shortcut: "Mod+C", label: "Kopya", scope: "sales" },
      { id: "redo", shortcut: "Mod+Y", label: "Yinele" },
    ];
    expect(findShortcutConflicts(bindings, "mac")).toEqual([
      { shortcut: "⌘C", ids: ["copy"], reserved: "Kopyala" },
    ]);
    expect(findShortcutConflicts(bindings, "windows")).toEqual([
      { shortcut: "Ctrl+C", ids: ["copy"], reserved: "Kopyala" },
      { shortcut: "Ctrl+Y", ids: ["redo"], reserved: "Yinele" },
    ]);
    expect(
      findShortcutConflicts(
        [{ id: "q", shortcut: "Shift+Meta+z", label: "Q" }],
        "mac"
      )
    ).toEqual([{ shortcut: "⇧⌘Z", ids: ["q"], reserved: "Yinele" }]);
  });

  test("should list every binding of a reserved shortcut", () => {
    expect(
      findShortcutConflicts(
        [
          { id: "a", shortcut: "Alt+F4", label: "A", scope: "x" },
          { id: "b", shortcut: "Alt+F4", label: "B", scope: "y" },
        ],
        "other"
      )
    ).toEqual([
      { shortcut: "Alt+F4", ids: ["a", "b"], reserved: "Pencereyi kapat" },
    ]);
  });

  test("should keep the reserved shortcuts of each platform", () => {
    expect(RESERVED_SHORTCUTS.mac["Meta+Q"]).toBe("Programdan çık");
    expect(RESERVED_SHORTCUTS.windows.F1).toBe("Yardım");
    expect(RESERVED_SHORTCUTS.other["Ctrl+W"]).toBe(undefined);
  });
});
