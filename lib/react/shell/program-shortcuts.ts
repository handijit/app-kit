import { findShortcutConflicts } from "@handijitcom/app-kit";
import type { KeyBinding, WindowPlatform } from "@handijitcom/app-kit";

import type { ShortcutAction } from "../keymap/use-shortcuts";
import { SHELL_KEYS } from "./shell-keys";

/**
 * A key of the program's own, on every screen ("F9": Yeni satış). It works in a text field when it
 * is a function key or has Ctrl, ⌘ or Alt (a plain key is typed there), and never behind an open
 * dialog; a screen that takes the same key itself comes first.
 */
type ProgramShortcut = KeyBinding &
  Omit<ShortcutAction, "shortcut"> & {
    /**
     * It opens a form or writes (Yeni rezervasyon, Kapıdan gelen): while the program is read-only
     * the key says why, in the greyed button's words, and does nothing else.
     */
    writes?: boolean;
  };

/** The keys the frame itself takes, beside `SHELL_KEYS`: the help, and the sections by number. */
const FRAME_KEYS: readonly KeyBinding[] = [
  { id: "shell.help", shortcut: "F1", label: "Yardım", group: "Genel" },
  ...Array.from({ length: 8 }, (_, index) => ({
    id: `shell.section.${String(index + 2)}`,
    shortcut: `Mod+${String(index + 2)}`,
    label: `${String(index + 2)}. bölüm`,
    group: "Genel",
  })),
];

const PLATFORMS: readonly WindowPlatform[] = ["windows", "mac", "other"];

/**
 * What is wrong with a program's shortcuts, on any system: one that takes the shell's key (Ctrl+K,
 * F1, Ctrl+1…9), a key the system or a text field keeps (Ctrl+C), or two on one key. Empty when
 * all is well. `ProgramFrame` refuses such a list, so a program's first test sees it.
 */
const programShortcutConflicts = (
  shortcuts: readonly KeyBinding[]
): string[] => {
  const own = new Set(shortcuts.map(({ id }) => id));
  const found = PLATFORMS.flatMap((platform) =>
    findShortcutConflicts(
      [...SHELL_KEYS, ...FRAME_KEYS, ...shortcuts],
      platform
    )
      .filter(({ ids }) => ids.some((id) => own.has(id)))
      .map(
        ({ shortcut, ids, reserved }) =>
          `${shortcut}: ${ids.join(", ")}${reserved === null ? "" : ` (${reserved})`}`
      )
  );
  return [...new Set(found)];
};

export type { ProgramShortcut };
export { FRAME_KEYS, programShortcutConflicts };
