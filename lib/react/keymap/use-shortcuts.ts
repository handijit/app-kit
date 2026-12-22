import { matchesShortcut, platformOf } from "@handijitcom/app-kit";
import type { Shortcut, WindowPlatform } from "@handijitcom/app-kit";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

import { isTypingTarget } from "../early-input/early-input";
import { hasOpenDialog } from "../platform/has-open-dialog";

/** A shortcut and its work, for `useShortcuts`. */
type ShortcutAction = {
  shortcut: Shortcut;
  run: () => void;
  /** Off for now (a step that cannot go on). Default on. */
  isEnabled?: boolean;
  /**
   * Whether it works while the focus is in a text field. Default: yes for a shortcut with ⌘,
   * Ctrl or Alt, a function key or Escape; no for a plain key, which the field types.
   */
  inFields?: boolean;
};

/** The platform of this window, from its user agent. */
const currentPlatform = (): WindowPlatform => platformOf(navigator.userAgent);

const worksInFields = (shortcut: Shortcut): boolean =>
  /(^|\+)(Mod|Ctrl|Control|Alt|Option|Meta|Cmd)\+/i.test(shortcut) ||
  /(^|\+)(F\d{1,2}|Escape)$/.test(shortcut);

/** Runs the first action the key is the shortcut of, and takes the key; else leaves it alone. */
const takeShortcut = (
  event: KeyboardEvent,
  actions: readonly ShortcutAction[]
): void => {
  if (event.defaultPrevented || hasOpenDialog()) return;
  const platform = currentPlatform();
  const inField = isTypingTarget(event.target);
  for (const action of actions) {
    if (action.isEnabled === false) continue;
    if (inField && !(action.inFields ?? worksInFields(action.shortcut)))
      continue;
    if (!matchesShortcut(event, action.shortcut, platform)) continue;
    event.preventDefault();
    action.run();
    return;
  }
};

/**
 * A pattern's shortcuts as one `onKeyDown` handler for its root: the first action whose
 * shortcut matches runs and the key goes no further. A key another handler took, a key while a
 * dialog owns the keyboard and a plain key in a text field are left alone. The handler is
 * stable; it always reads the latest actions.
 */
const useShortcuts = (
  actions: readonly ShortcutAction[]
): ((event: ReactKeyboardEvent) => void) => {
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  });
  return useCallback((event: ReactKeyboardEvent): void => {
    takeShortcut(event.nativeEvent, latest.current);
  }, []);
};

/**
 * The program's shortcuts, on every screen: one listener on the window, so a screen's own handler
 * takes its key first. A key held down runs once.
 */
const useProgramShortcuts = (actions: readonly ShortcutAction[]): void => {
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (!event.repeat) takeShortcut(event, latest.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
};

export type { ShortcutAction };
export { currentPlatform, useProgramShortcuts, useShortcuts };
