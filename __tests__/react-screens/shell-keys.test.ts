import { describe, expect, test } from "vitest";

import { findShortcutConflicts } from "../../lib/index";
import {
  CALENDAR_KEYS,
  COMPARISON_KEYS,
  DASHBOARD_KEYS,
  DOCUMENT_KEYS,
  KANBAN_KEYS,
  RETURN_ENTRY_KEYS,
  SALES_KEYS,
  programShortcutConflicts,
  SHELL_KEYS,
  WIZARD_KEYS,
} from "../../lib/react";
import { RECORD_KEYS } from "../../lib/records";

describe("SHELL_KEYS", () => {
  test("should put the global search on Mod+K and the palette on Mod+Shift+P", () => {
    const byId = Object.fromEntries(
      SHELL_KEYS.map((binding) => [binding.id, binding.shortcut])
    );
    expect(byId["shell.search"]).toBe("Mod+K");
    expect(byId["shell.commands"]).toBe("Mod+Shift+P");
    expect(Object.values(byId)).not.toContain("Mod+F");
  });

  test.each(["mac", "windows", "other"] as const)(
    "should clash with no screen's key on %s",
    (platform) => {
      const map = [
        ...SHELL_KEYS,
        ...RECORD_KEYS,
        ...WIZARD_KEYS,
        ...DASHBOARD_KEYS,
        ...CALENDAR_KEYS,
        ...KANBAN_KEYS,
        ...SALES_KEYS,
        ...DOCUMENT_KEYS,
        ...RETURN_ENTRY_KEYS,
        ...COMPARISON_KEYS,
      ];
      expect(
        findShortcutConflicts(map, platform).filter((conflict) =>
          conflict.ids.some((id) => id.startsWith("shell."))
        )
      ).toEqual([]);
    }
  );
});

describe("programShortcutConflicts", () => {
  const key = (id: string, shortcut: string) => ({ id, shortcut, label: id });

  test("should pass the keys a program takes for its work", () => {
    expect(
      programShortcutConflicts(
        ["F2", "F3", "F4", "F9"].map((name) => key(name, name))
      )
    ).toEqual([]);
  });

  test.each([
    ["the global search", "Mod+K", "shell.search"],
    ["the palette", "Mod+Shift+P", "shell.commands"],
    ["Back", "Alt+ArrowLeft", "shell.back"],
    ["the help", "F1", "shell.help"],
    ["a section", "Mod+7", "shell.section.7"],
    ["what every text field keeps", "Mod+C", "Kopyala"],
  ])("should refuse %s", (_, shortcut, holder) => {
    expect(programShortcutConflicts([key("own", shortcut)]).join()).toContain(
      holder
    );
  });

  test("should refuse two of its own on one key", () => {
    expect(programShortcutConflicts([key("a", "F9"), key("b", "F9")])).toEqual([
      "F9: a, b",
    ]);
  });
});
