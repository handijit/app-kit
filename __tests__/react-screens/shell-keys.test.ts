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
