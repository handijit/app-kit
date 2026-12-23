/**
 * Keys typed while a screen mounts (extracted from Stok Takip Programı, where a 1.0 review found
 * keystrokes lost to a mounting screen). A screen that opens to be typed into (a new document, a new
 * product card, the quick sale, a count's readings) takes a moment to appear: its code loads,
 * its data is read, then its field takes the focus. A person who knows the program, or a
 * scanner, does not wait for it: the keys of that moment land on the page, and the scanner's
 * burst detector there swallows them. Nothing typed may be lost (keystroke-loss finding of the
 * 1.0 round), so while such a screen mounts the keys are held here, in order, and handed to the
 * field that takes the focus, as if typed into it: each key's `keydown` with its original time
 * (a scanner's burst is still told from typing), each character inserted as typing inserts it.
 *
 * Held keys are never dropped: when no field comes (the screen had none, the time ran out,
 * a button took the focus) they are handed to whatever has the focus then, with their times,
 * so a scan there still reaches the global scan as it would have. A shorter hold works the
 * same way while any screen's code is still loading (ScreenLoading: ⌘2 then ⌘N as fast as a
 * person can). A held key that opens another screen (⌘N handed to the product list) holds the
 * keys after it again until that screen is there.
 */

/** A held key, as the page saw it. */
type HeldKey = {
  key: string;
  code: string;
  timeStamp: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  /** The key was kept down: it types on, but presses a button once. */
  repeat: boolean;
};

type EarlyInputOptions = {
  /** Where the keys come from (window). */
  target?: Window;
  /** How long a screen may take to give a field the focus; then the held keys are handed on. */
  timeoutMs?: number;
  /** Runs `step` after the screen's own work of this moment (its render, effects, focus). */
  defer?: (step: () => void) => void;
};

type EarlyInput = {
  /** A screen that will take typing is mounting: hold the keys until its field has the focus. */
  arm: () => void;
  /**
   * A screen's code is loading: hold the shortcuts and characters typed meanwhile; the returned
   * function ends the hold (unless a screen armed for its field meanwhile).
   */
  holdWhileLoading: () => () => void;
  /** The screen settled without a field (or another screen opened): hand on what was held. */
  release: () => void;
  /** Whether keys are being held or handed over now. */
  readonly isActive: boolean;
  /** Removes the listeners. */
  dispose: () => void;
};

const MODIFIERS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
]);

/** A field typing goes into: a text input, a text area, an editable element. */
const isTypingTarget = (
  element: EventTarget | null
): element is HTMLElement => {
  if (!(element instanceof HTMLElement)) return false;
  if (element instanceof HTMLTextAreaElement)
    return !element.readOnly && !element.disabled;
  if (element instanceof HTMLInputElement) {
    const textual = [
      "text",
      "search",
      "tel",
      "url",
      "email",
      "password",
      "number",
      "",
    ];
    return (
      textual.includes(element.type) && !element.readOnly && !element.disabled
    );
  }
  return element.isContentEditable === true;
};

type KeyFacts = Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey">;

/**
 * A key that types a character: one character, no shortcut modifier. A character typed with
 * AltGr (Ctrl+Alt on Windows, "@" on Turkish Q) or Option on a Mac counts.
 */
const typesCharacter = (event: KeyFacts): boolean =>
  [...event.key].length === 1 &&
  !event.metaKey &&
  !(event.ctrlKey && !event.altKey);

/** A key that may be a screen's shortcut: with ⌘, Ctrl or Alt, or a function key. */
const isShortcut = (event: KeyFacts): boolean =>
  !typesCharacter(event) &&
  (event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    /^F\d{1,2}$/.test(event.key));

/** What the keyboard presses, and which of its two keys does. */
const PRESSED: Readonly<Record<string, string>> = {
  Enter: 'button, a[href], summary, input:is([type="button"], [type="submit"])',
  " ": 'button, summary, input:is([type="button"], [type="submit"], [type="checkbox"], [type="radio"])',
};

/** Whether the browser would press the element with this key: it does so for a person's key only. */
const isPressedBy = (element: HTMLElement, key: HeldKey): boolean =>
  !key.repeat &&
  !key.ctrlKey &&
  !key.altKey &&
  !key.metaKey &&
  PRESSED[key.key] !== undefined &&
  element.matches(PRESSED[key.key] as string);

const holdOf = (event: KeyboardEvent): HeldKey => ({
  key: event.key,
  code: event.code,
  timeStamp: event.timeStamp,
  shiftKey: event.shiftKey,
  ctrlKey: event.ctrlKey,
  altKey: event.altKey,
  metaKey: event.metaKey,
  repeat: event.repeat,
});

/** Inserts `text` at the field's caret, as typing does (React's `onChange` sees it). */
const insertText = (field: HTMLElement, text: string): void => {
  const doc = field.ownerDocument;
  // Chromium types through the editing command: the caret, the selection and maxLength hold,
  // and the field gets beforeinput and input as from the keyboard.
  if (
    typeof doc.execCommand === "function" &&
    doc.execCommand("insertText", false, text)
  )
    return;
  if (!(
    field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
  ))
    return;
  const caret = (): [number, number] => {
    try {
      return [
        field.selectionStart ?? field.value.length,
        field.selectionEnd ?? field.value.length,
      ];
    } catch {
      return [field.value.length, field.value.length];
    }
  };
  const [start, end] = caret();
  const next = field.value.slice(0, start) + text + field.value.slice(end);
  if (field.maxLength >= 0 && next.length > field.maxLength) return;
  // The prototype's setter: React tracks the value it last wrote through the element's own one.
  const proto =
    field instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(
    field,
    next
  );
  try {
    field.setSelectionRange(start + text.length, start + text.length);
  } catch {
    // A number field has no caret to place.
  }
  field.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      data: text,
      inputType: "insertText",
    })
  );
};

/** Two tasks later: the render a key caused, its effects and its focus are done by then. */
const defaultDefer = (step: () => void): void => {
  setTimeout(() => {
    setTimeout(() => {
      step();
    }, 0);
  }, 0);
};

/** What an armed holder waits for: a field's focus, or a screen's code. */
type Mode = "field" | "loading";

const DIALOG = 'dialog[open], [role="dialog"], [role="alertdialog"]';

/**
 * The holder. Its `keydown` listener sits on the window's capture phase and must be the first
 * one there (installed before the screens mount their scanners and shortcuts): a held key
 * reaches nothing else.
 */
const createEarlyInput = ({
  target = window,
  timeoutMs = 5000,
  defer = defaultDefer,
}: EarlyInputOptions = {}): EarlyInput => {
  let state: "idle" | "armed" | "handing" = "idle";
  let mode: Mode = "loading";
  const held: HeldKey[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Set while a held key is being handed over: that event is ours, not the person's. */
  let replaying = false;
  /** A hold a handed key asked for (it opened a screen): taken before the next key. */
  let pending: { mode: Mode; token: number } | null = null;
  /** Which loading hold is the current one. */
  let loadingToken = 0;

  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const hold = (next: Mode): void => {
    state = "armed";
    mode = next;
    clearTimer();
    timer = setTimeout(() => {
      release();
    }, timeoutMs);
  };

  const handOne = (key: HeldKey): void => {
    const doc = target.document;
    const field =
      doc.activeElement instanceof HTMLElement ? doc.activeElement : doc.body;
    const event = new KeyboardEvent("keydown", {
      key: key.key,
      code: key.code,
      shiftKey: key.shiftKey,
      ctrlKey: key.ctrlKey,
      altKey: key.altKey,
      metaKey: key.metaKey,
      repeat: key.repeat,
      bubbles: true,
      cancelable: true,
    });
    // The time it was typed, not now: the field's key timeline tells a scanner from typing.
    Object.defineProperty(event, "timeStamp", { value: key.timeStamp });
    replaying = true;
    try {
      field.dispatchEvent(event);
    } finally {
      replaying = false;
    }
    // What took the key, or moved the focus with it, has done its work.
    if (event.defaultPrevented) return;
    if (isPressedBy(field, key)) {
      if (doc.activeElement === field) field.click();
    } else if (typesCharacter(key) && isTypingTarget(field))
      insertText(field, key.key);
  };

  function handOver(): void {
    if (pending !== null) {
      // The key handed last opened a screen: the rest waits for it, unless its field is there.
      const { mode: next } = pending;
      pending = null;
      if (!(
        next === "field" && isTypingTarget(target.document.activeElement)
      )) {
        hold(next);
        return;
      }
    }
    const next = held.shift();
    if (next === undefined) {
      state = "idle";
      return;
    }
    // Characters go in one after another; a key that acts (Enter, Escape, a shortcut, a button's Space) waits
    // for the screen to take the characters before it, and the next key waits for its work.
    const isPress =
      next.key === " " && !isTypingTarget(target.document.activeElement);
    if (!typesCharacter(next) || isPress) {
      defer(() => {
        handOne(next);
        defer(handOver);
      });
      return;
    }
    handOne(next);
    handOver();
  }

  function release(): void {
    if (state === "handing") {
      // A screen a handed key opened has no field (an approved document): no waiting for one.
      if (pending?.mode === "field") pending = null;
      return;
    }
    clearTimer();
    if (held.length === 0) {
      state = "idle";
      return;
    }
    state = "handing";
    // The screen's focus may move on while it finishes mounting: the keys go where it is then.
    defer(handOver);
  }

  /**
   * A field has the focus while a screen's field is awaited: it is the new screen's if it still
   * has the focus once the move is drawn. The one the palette hands the focus back to (the old
   * screen's scan bar) is gone by then, and the keys typed into it meanwhile are held.
   */
  const verifyField = (): void => {
    defer(() => {
      if (
        state === "armed" &&
        mode === "field" &&
        isTypingTarget(target.document.activeElement)
      )
        release();
    });
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (
      state === "idle" ||
      replaying ||
      event.isComposing ||
      MODIFIERS.has(event.key)
    )
      return;
    if (state === "armed") {
      const isTyping = isTypingTarget(event.target);
      const isHeldKind = typesCharacter(event) || isShortcut(event);
      if (mode === "field") {
        if (isTyping) verifyField();
        // Nothing held yet: Tab, Escape, the arrows work as ever.
        if (held.length === 0 && !isHeldKind) return;
      } else if (held.length > 0) {
        // A field has the focus now: what was held goes first, this key after it.
        if (isTyping) release();
      } else if (isTyping ? !isShortcut(event) : !isHeldKind) {
        // Typing into a field that stays, Tab, Escape, the arrows: they work as ever.
        return;
      }
    }
    held.push(holdOf(event));
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const onFocusIn = (event: FocusEvent): void => {
    if (state !== "armed") return;
    if (isTypingTarget(event.target)) {
      if (mode === "field") verifyField();
      else release();
    } else if (
      event.target instanceof HTMLElement &&
      event.target !== target.document.body &&
      (mode === "loading" || event.target.closest(DIALOG) !== null)
    ) {
      // The loaded screen put the focus somewhere, or a dialog took it: the keys go there, as
      // they would have. While a field is awaited, the focus the palette hands back to the
      // button it was opened from (it stays in the sidebar) is no reason to stop waiting.
      release();
    }
  };

  const onPointerDown = (): void => {
    if (state === "armed") release();
  };

  target.addEventListener("keydown", onKeyDown, true);
  target.addEventListener("focusin", onFocusIn, true);
  target.addEventListener("pointerdown", onPointerDown, true);

  return {
    arm: () => {
      if (state === "handing") pending = { mode: "field", token: 0 };
      else hold("field");
    },
    holdWhileLoading: () => {
      loadingToken += 1;
      const token = loadingToken;
      if (state === "handing") {
        if (pending?.mode !== "field") pending = { mode: "loading", token };
      } else if (state === "idle" || mode === "loading") {
        hold("loading");
      }
      return () => {
        if (token !== loadingToken) return;
        if (pending?.mode === "loading" && pending.token === token)
          pending = null;
        else if (state === "armed" && mode === "loading") release();
      };
    },
    release,
    get isActive() {
      return state !== "idle";
    },
    dispose: () => {
      clearTimer();
      target.removeEventListener("keydown", onKeyDown, true);
      target.removeEventListener("focusin", onFocusIn, true);
      target.removeEventListener("pointerdown", onPointerDown, true);
    },
  };
};

export type { EarlyInput, EarlyInputOptions, HeldKey };
export {
  createEarlyInput,
  insertText,
  isShortcut,
  isTypingTarget,
  typesCharacter,
};
