import type { WindowPlatform } from "../platform/platform";

/**
 * A shortcut as text: modifiers and a key joined by "+", `Mod` being ⌘ on a Mac and Ctrl
 * elsewhere: "Mod+S", "Mod+Shift+Enter", "Alt+ArrowLeft", "F9", "Escape", "?". The key is a
 * `KeyboardEvent.key` (a letter in any case).
 */
type Shortcut = string;

/** One entry of a keyboard map. */
type KeyBinding = {
  /** Unique within its map: "wizard.next", "sales.pay.cash". */
  id: string;
  shortcut: Shortcut;
  /** What it does, as the keyboard map lists it ("İleri"). */
  label: string;
  /** The heading it is listed under ("Sihirbaz", "Hızlı satış"). */
  group?: string;
  /**
   * Where it works: a screen's or pattern's name, or `global` (every screen, the default). Two
   * bindings conflict when they share a shortcut and a scope, or one of them is global.
   */
  scope?: string;
};

/** Two or more bindings on one shortcut, or a binding on a shortcut the system keeps. */
type ShortcutConflict = {
  /** The shortcut, written for the platform. */
  shortcut: string;
  /** The bindings that take it. */
  ids: string[];
  /** What the system does with it ("Kopyala"), when it is one of `RESERVED_SHORTCUTS`. */
  reserved: string | null;
};

type ParsedShortcut = {
  key: string;
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
};

/** The shortcuts the operating system or every text field keeps, per platform. */
const RESERVED_SHORTCUTS: Readonly<
  Record<WindowPlatform, Readonly<Record<string, string>>>
> = {
  mac: {
    "Meta+C": "Kopyala",
    "Meta+V": "Yapıştır",
    "Meta+X": "Kes",
    "Meta+A": "Tümünü seç",
    "Meta+Z": "Geri al",
    "Meta+Shift+Z": "Yinele",
    "Meta+Q": "Programdan çık",
    "Meta+W": "Pencereyi kapat",
    "Meta+H": "Programı gizle",
    "Meta+M": "Pencereyi küçült",
    "Meta+Tab": "Programlar arasında geç",
    "Meta+,": "Ayarlar",
  },
  windows: {
    "Ctrl+C": "Kopyala",
    "Ctrl+V": "Yapıştır",
    "Ctrl+X": "Kes",
    "Ctrl+A": "Tümünü seç",
    "Ctrl+Z": "Geri al",
    "Ctrl+Y": "Yinele",
    "Ctrl+Shift+Z": "Yinele",
    "Alt+F4": "Pencereyi kapat",
    "Ctrl+W": "Sekmeyi kapat",
    "Alt+Tab": "Programlar arasında geç",
    F1: "Yardım",
  },
  other: {
    "Ctrl+C": "Kopyala",
    "Ctrl+V": "Yapıştır",
    "Ctrl+X": "Kes",
    "Ctrl+A": "Tümünü seç",
    "Ctrl+Z": "Geri al",
    "Ctrl+Y": "Yinele",
    "Ctrl+Shift+Z": "Yinele",
    "Alt+F4": "Pencereyi kapat",
  },
};

const MODIFIERS = new Set([
  "mod",
  "ctrl",
  "control",
  "alt",
  "option",
  "shift",
  "meta",
  "cmd",
]);

/** Reads a shortcut's text; an empty key or an unknown modifier is an error. */
const parseShortcut = (shortcut: Shortcut): ParsedShortcut => {
  const parts = shortcut === "+" ? ["+"] : shortcut.split("+");
  // "Mod++" is Mod and the plus key.
  if (parts.at(-1) === "" && parts.length > 1) parts.splice(-2, 2, "+");
  const key = parts.pop() as string;
  if (key === "") throw new RangeError(`A shortcut needs a key: "${shortcut}"`);
  const parsed: ParsedShortcut = {
    key: key.length === 1 ? key.toLowerCase() : key,
    mod: false,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
  };
  for (const part of parts) {
    const name = part.toLowerCase();
    if (!MODIFIERS.has(name))
      throw new RangeError(`Unknown modifier "${part}" in "${shortcut}"`);
    if (name === "mod") parsed.mod = true;
    else if (name === "ctrl" || name === "control") parsed.ctrl = true;
    else if (name === "alt" || name === "option") parsed.alt = true;
    else if (name === "shift") parsed.shift = true;
    else parsed.meta = true;
  }
  return parsed;
};

/** The modifiers a shortcut needs on a platform, `Mod` resolved. */
const resolved = (
  parsed: ParsedShortcut,
  platform: WindowPlatform
): ParsedShortcut => ({
  ...parsed,
  mod: false,
  meta: parsed.meta || (parsed.mod && platform === "mac"),
  ctrl: parsed.ctrl || (parsed.mod && platform !== "mac"),
});

/** The part of a key event a shortcut is matched against. */
type ShortcutEvent = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey"
> &
  Partial<Pick<KeyboardEvent, "code">>;

/**
 * Whether a key event is the shortcut on a platform. A letter matches in either case; Shift
 * must match when the shortcut names it, or when the key is not a printable character (so
 * "?" matches Shift+/ as typed, and "Mod+Enter" does not match Mod+Shift+Enter). A letter is
 * also matched by its key's position (`code`), so Option+S on a Mac, which types "ß", is Alt+S.
 */
const matchesShortcut = (
  event: ShortcutEvent,
  shortcut: Shortcut,
  platform: WindowPlatform
): boolean => {
  const want = resolved(parseShortcut(shortcut), platform);
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const byPosition =
    /^[a-z]$/.test(want.key) && event.code === `Key${want.key.toUpperCase()}`;
  if (key !== want.key && !byPosition) return false;
  if (event.ctrlKey !== want.ctrl || event.metaKey !== want.meta) return false;
  if (event.altKey !== want.alt) return false;
  // A letter's Shift is part of the shortcut (⌘⇧Z is redo, not undo); a symbol's Shift is how
  // some layouts type it ("?"), so it is not asked of a printable key that is no letter.
  if (/^[a-z]$/.test(want.key)) return event.shiftKey === want.shift;
  const printable = want.key.length === 1;
  return want.shift ? event.shiftKey : printable || !event.shiftKey;
};

const KEY_NAMES: Readonly<Record<string, string>> = {
  Enter: "Enter",
  Escape: "Esc",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Backspace: "⌫",
  Delete: "Del",
  PageUp: "PgUp",
  PageDown: "PgDn",
  " ": "Boşluk",
};

/** The keys of a shortcut as a keyboard map draws them: ["⌘", "⇧", "Enter"] or ["Ctrl", "Shift", "Enter"]. */
const shortcutKeys = (
  shortcut: Shortcut,
  platform: WindowPlatform
): string[] => {
  const want = resolved(parseShortcut(shortcut), platform);
  const mac = platform === "mac";
  const keys: string[] = [];
  if (want.ctrl) keys.push(mac ? "⌃" : "Ctrl");
  if (want.alt) keys.push(mac ? "⌥" : "Alt");
  if (want.shift) keys.push(mac ? "⇧" : "Shift");
  if (want.meta) keys.push(mac ? "⌘" : "Win");
  const key =
    KEY_NAMES[want.key] ??
    (want.key.length === 1 ? want.key.toUpperCase() : want.key);
  keys.push(key);
  return keys;
};

/** A shortcut written for a platform: "⌘⇧Enter", "Ctrl+Shift+Enter". */
const formatShortcut = (shortcut: Shortcut, platform: WindowPlatform): string =>
  shortcutKeys(shortcut, platform).join(platform === "mac" ? "" : "+");

/** The text of a shortcut with every modifier spelt out for the platform, to compare two. */
const canonical = (shortcut: Shortcut, platform: WindowPlatform): string => {
  const want = resolved(parseShortcut(shortcut), platform);
  return [
    want.ctrl ? "Ctrl" : "",
    want.meta ? "Meta" : "",
    want.alt ? "Alt" : "",
    want.shift ? "Shift" : "",
    want.key.length === 1 ? want.key.toUpperCase() : want.key,
  ]
    .filter((part) => part !== "")
    .join("+");
};

/**
 * The conflicts of a keyboard map on a platform: shortcuts two bindings take in one scope (or
 * one global and one anywhere), and shortcuts the system or every text field keeps (Ctrl+Y is
 * "Yinele" on Windows; ⌘Q quits on a Mac). A program checks its whole map in a test.
 */
const findShortcutConflicts = (
  bindings: readonly KeyBinding[],
  platform: WindowPlatform
): ShortcutConflict[] => {
  const byShortcut = new Map<string, KeyBinding[]>();
  for (const binding of bindings) {
    const key = canonical(binding.shortcut, platform);
    byShortcut.set(key, [...(byShortcut.get(key) ?? []), binding]);
  }
  const reserved = RESERVED_SHORTCUTS[platform];
  const conflicts: ShortcutConflict[] = [];
  for (const [key, taken] of byShortcut) {
    const clashing = new Set<string>();
    taken.forEach((binding, index) => {
      for (const other of taken.slice(index + 1)) {
        const a = binding.scope ?? "global";
        const b = other.scope ?? "global";
        if (a === b || a === "global" || b === "global") {
          clashing.add(binding.id);
          clashing.add(other.id);
        }
      }
    });
    const system = reserved[key] ?? null;
    if (clashing.size > 0 || system !== null)
      conflicts.push({
        shortcut: formatShortcut((taken[0] as KeyBinding).shortcut, platform),
        ids:
          system === null ? [...clashing] : taken.map((binding) => binding.id),
        reserved: system,
      });
  }
  return conflicts;
};

export type { KeyBinding, Shortcut, ShortcutConflict, ShortcutEvent };
export {
  findShortcutConflicts,
  formatShortcut,
  matchesShortcut,
  parseShortcut,
  RESERVED_SHORTCUTS,
  shortcutKeys,
};
