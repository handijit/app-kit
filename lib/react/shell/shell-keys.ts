import type { KeyBinding } from "@handijitcom/app-kit";

/**
 * The keys of the shell, on every screen, for the program's keyboard map (`KeyboardMap`, Help)
 * and its conflict check (`findShortcutConflicts`). Ctrl+K (⌘K on a Mac) is the global search,
 * as the engines' shell asks; the command palette is Ctrl+Shift+P (⇧⌘P).
 */
const SHELL_KEYS: readonly KeyBinding[] = [
  {
    id: "shell.search",
    shortcut: "Mod+K",
    label: "Genel arama",
    group: "Genel",
  },
  {
    id: "shell.search.slash",
    shortcut: "/",
    label: "Genel arama (bir alanın dışında)",
    group: "Genel",
  },
  {
    id: "shell.commands",
    shortcut: "Mod+Shift+P",
    label: "Komutlar",
    group: "Genel",
  },
  {
    id: "shell.section",
    shortcut: "Mod+1",
    label: "İlk dokuz bölüm (1–9)",
    group: "Genel",
  },
  {
    id: "shell.back",
    shortcut: "Alt+ArrowLeft",
    label: "Geri",
    group: "Genel",
  },
  {
    id: "shell.back.bracket",
    shortcut: "Mod+[",
    label: "Geri",
    group: "Genel",
  },
];

export { SHELL_KEYS };
