import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { EarlyInput } from "../../lib/react";
import {
  createEarlyInput,
  insertText,
  isShortcut,
  isTypingTarget,
  typesCharacter,
} from "../../lib/react";

/** A defer the test runs by hand: `flush` runs every step, and the steps they defer. */
const queue: (() => void)[] = [];
const defer = (step: () => void): void => {
  queue.push(step);
};
const flush = (): void => {
  for (let step = queue.shift(); step !== undefined; step = queue.shift())
    step();
};

/** The keys that reached the page past the holder: "<key>@<target tag>". */
const reached: string[] = [];
const record = (event: KeyboardEvent): void => {
  const target = event.target as Element;
  reached.push(`${event.key}@${target.tagName.toLowerCase()}`);
};

const add = <T extends HTMLElement>(html: string): T => {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const element = holder.firstElementChild as T;
  document.body.append(element);
  return element;
};

const press = (
  target: Element,
  key: string,
  init: KeyboardEventInit = {}
): boolean => fireEvent.keyDown(target, { key, ...init });

/** Types `keys` (one character each) on `target`. */
const type = (target: Element, keys: string): void => {
  for (const key of keys) press(target, key);
};

let holder: EarlyInput;

beforeEach(() => {
  vi.useFakeTimers();
  queue.length = 0;
  reached.length = 0;
  document.addEventListener("keydown", record);
  holder = createEarlyInput({ defer, timeoutMs: 1000 });
});

afterEach(() => {
  holder.dispose();
  document.removeEventListener("keydown", record);
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("typesCharacter", () => {
  const facts = { ctrlKey: false, altKey: false, metaKey: false };

  test("should be true for one character without a shortcut modifier", () => {
    expect(typesCharacter({ ...facts, key: "a" })).toBe(true);
    expect(typesCharacter({ ...facts, key: "ğ" })).toBe(true);
    expect(typesCharacter({ ...facts, key: "😀" })).toBe(true);
  });

  test("should be true for AltGr and Option characters", () => {
    expect(
      typesCharacter({ ...facts, key: "@", ctrlKey: true, altKey: true })
    ).toBe(true);
    expect(typesCharacter({ ...facts, key: "ß", altKey: true })).toBe(true);
  });

  test("should be false for named keys and shortcuts", () => {
    expect(typesCharacter({ ...facts, key: "Enter" })).toBe(false);
    expect(typesCharacter({ ...facts, key: "s", metaKey: true })).toBe(false);
    expect(typesCharacter({ ...facts, key: "s", ctrlKey: true })).toBe(false);
  });
});

describe("isShortcut", () => {
  const facts = { ctrlKey: false, altKey: false, metaKey: false };

  test("should be true for ⌘, Ctrl and Alt combinations and function keys", () => {
    expect(isShortcut({ ...facts, key: "s", metaKey: true })).toBe(true);
    expect(isShortcut({ ...facts, key: "n", ctrlKey: true })).toBe(true);
    expect(isShortcut({ ...facts, key: "ArrowLeft", altKey: true })).toBe(true);
    expect(isShortcut({ ...facts, key: "F2" })).toBe(true);
    expect(isShortcut({ ...facts, key: "F12" })).toBe(true);
  });

  test("should be false for characters and plain named keys", () => {
    expect(isShortcut({ ...facts, key: "a" })).toBe(false);
    expect(isShortcut({ ...facts, key: "ß", altKey: true })).toBe(false);
    expect(isShortcut({ ...facts, key: "Tab" })).toBe(false);
    expect(isShortcut({ ...facts, key: "F123" })).toBe(false);
  });
});

describe("isTypingTarget", () => {
  test("should be false for what is not an HTML element", () => {
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
    expect(
      isTypingTarget(
        document.createElementNS("http://www.w3.org/2000/svg", "svg")
      )
    ).toBe(false);
  });

  test("should judge a text area by whether it can be typed into", () => {
    const area = document.createElement("textarea");
    expect(isTypingTarget(area)).toBe(true);
    area.readOnly = true;
    expect(isTypingTarget(area)).toBe(false);
    area.readOnly = false;
    area.disabled = true;
    expect(isTypingTarget(area)).toBe(false);
  });

  test("should judge an input by its type and whether it can be typed into", () => {
    const input = document.createElement("input");
    for (const kind of [
      "text",
      "search",
      "tel",
      "url",
      "email",
      "password",
      "number",
    ]) {
      input.type = kind;
      expect(isTypingTarget(input)).toBe(true);
    }
    input.type = "checkbox";
    expect(isTypingTarget(input)).toBe(false);
    input.type = "text";
    input.readOnly = true;
    expect(isTypingTarget(input)).toBe(false);
    input.readOnly = false;
    input.disabled = true;
    expect(isTypingTarget(input)).toBe(false);
  });

  test("should judge another element by whether it is editable", () => {
    const div = document.createElement("div");
    expect(isTypingTarget(div)).toBe(false);
    Object.defineProperty(div, "isContentEditable", { value: true });
    expect(isTypingTarget(div)).toBe(true);
  });
});

describe("insertText", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "execCommand");
  });

  test("should type through the editing command where it works", () => {
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommand,
    });
    const input = add<HTMLInputElement>('<input value="ab">');
    insertText(input, "x");
    expect(execCommand).toHaveBeenCalledWith("insertText", false, "x");
    expect(input.value).toBe("ab");
  });

  test("should write the value itself when the editing command fails", () => {
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: () => false,
    });
    const input = add<HTMLInputElement>('<input value="ab">');
    input.setSelectionRange(1, 1);
    const inputs: string[] = [];
    input.addEventListener("input", (event) => {
      inputs.push((event as InputEvent).data ?? "");
    });
    insertText(input, "x");
    expect(input.value).toBe("axb");
    expect(input.selectionStart).toBe(2);
    expect(inputs).toEqual(["x"]);
  });

  test("should replace the selection of a text area", () => {
    const area = add<HTMLTextAreaElement>("<textarea>abcd</textarea>");
    area.setSelectionRange(1, 3);
    insertText(area, "XY");
    expect(area.value).toBe("aXYd");
    expect(area.selectionStart).toBe(3);
  });

  test("should append to a number field, which has no caret", () => {
    const input = add<HTMLInputElement>('<input type="number" value="12">');
    insertText(input, "3");
    expect(input.value).toBe("123");
  });

  test("should append when the caret cannot be read", () => {
    const input = add<HTMLInputElement>('<input value="ab">');
    Object.defineProperty(input, "selectionStart", {
      get: () => {
        throw new DOMException("no caret", "InvalidStateError");
      },
    });
    insertText(input, "c");
    expect(input.value).toBe("abc");
  });

  test("should insert nothing past the field's maxLength", () => {
    const input = add<HTMLInputElement>('<input value="ab" maxlength="2">');
    const onInput = vi.fn();
    input.addEventListener("input", onInput);
    insertText(input, "c");
    expect(input.value).toBe("ab");
    expect(onInput).not.toHaveBeenCalled();
  });

  test("should leave an editable element other than a field alone", () => {
    const div = add<HTMLDivElement>("<div>ab</div>");
    insertText(div, "c");
    expect(div.textContent).toBe("ab");
  });
});

describe("createEarlyInput", () => {
  test("should let every key through while idle", () => {
    expect(holder.isActive).toBe(false);
    expect(press(document.body, "a")).toBe(true);
    expect(reached).toEqual(["a@body"]);
  });

  test("should hold the keys typed while a screen mounts and hand them to its field", () => {
    holder.arm();
    expect(holder.isActive).toBe(true);
    expect(press(document.body, "a")).toBe(false);
    press(document.body, "b");
    press(document.body, "Enter");
    expect(reached).toEqual([]);
    const field = add<HTMLInputElement>("<input>");
    const submitted: string[] = [];
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") submitted.push(field.value);
    });
    field.focus();
    flush();
    expect(field.value).toBe("ab");
    expect(submitted).toEqual(["ab"]);
    expect(reached).toEqual(["a@input", "b@input", "Enter@input"]);
    expect(holder.isActive).toBe(false);
  });

  test("should hand each key over with the time it was typed", () => {
    holder.arm();
    const typed = new KeyboardEvent("keydown", {
      key: "7",
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(typed);
    const times: number[] = [];
    const field = add<HTMLInputElement>("<input>");
    field.addEventListener("keydown", (event) => {
      times.push(event.timeStamp);
    });
    field.focus();
    flush();
    expect(times).toEqual([typed.timeStamp]);
  });

  test("should let modifiers, composition and plain moves through before anything is held", () => {
    holder.arm();
    expect(press(document.body, "Shift")).toBe(true);
    expect(press(document.body, "a", { isComposing: true })).toBe(true);
    expect(press(document.body, "Tab")).toBe(true);
    expect(press(document.body, "Escape")).toBe(true);
    expect(reached).toEqual([
      "Shift@body",
      "a@body",
      "Tab@body",
      "Escape@body",
    ]);
    // Once a key is held, the moves after it wait their turn.
    expect(press(document.body, "x")).toBe(false);
    expect(press(document.body, "Tab")).toBe(false);
  });

  test("should wait for the new screen's field, not the old one the focus is in", () => {
    const old = add<HTMLInputElement>("<input>");
    old.focus();
    holder.arm();
    type(old, "ab");
    expect(old.value).toBe("");
    // The old screen goes away before the deferred check: the wait goes on.
    old.remove();
    flush();
    expect(holder.isActive).toBe(true);
    const field = add<HTMLInputElement>("<input>");
    field.focus();
    flush();
    expect(field.value).toBe("ab");
    expect(holder.isActive).toBe(false);
  });

  test("should hand the keys to the field a key was typed into once it stays", () => {
    const field = add<HTMLInputElement>("<input>");
    field.focus();
    holder.arm();
    type(field, "ab");
    flush();
    expect(field.value).toBe("ab");
    expect(holder.isActive).toBe(false);
  });

  test("should keep waiting when the deferred check finds it already released", () => {
    const field = add<HTMLInputElement>("<input>");
    holder.arm();
    press(document.body, "a");
    field.focus();
    holder.release();
    flush();
    expect(field.value).toBe("a");
    expect(holder.isActive).toBe(false);
  });

  test("should hand the keys on once the time runs out", () => {
    holder.arm();
    type(document.body, "ab");
    vi.advanceTimersByTime(999);
    expect(holder.isActive).toBe(true);
    vi.advanceTimersByTime(1);
    flush();
    expect(reached).toEqual(["a@body", "b@body"]);
    expect(holder.isActive).toBe(false);
  });

  test("should go idle at once when released with nothing held", () => {
    holder.arm();
    holder.release();
    expect(holder.isActive).toBe(false);
    expect(queue).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(holder.isActive).toBe(false);
  });

  test("should hand the keys on when the pointer goes down", () => {
    holder.arm();
    press(document.body, "a");
    fireEvent.pointerDown(document.body);
    flush();
    expect(reached).toEqual(["a@body"]);
    // Idle: a pointer changes nothing.
    fireEvent.pointerDown(document.body);
    expect(holder.isActive).toBe(false);
  });

  test("should hand the keys to a dialog that takes the focus while a field is awaited", () => {
    holder.arm();
    press(document.body, "a");
    const sidebar = add<HTMLButtonElement>("<button>Ürünler</button>");
    sidebar.focus();
    fireEvent.focusIn(document.body);
    expect(holder.isActive).toBe(true);
    expect(queue).toEqual([]);
    const dialog = add<HTMLDivElement>(
      '<div role="dialog"><button>Tamam</button></div>'
    );
    (dialog.firstElementChild as HTMLButtonElement).focus();
    flush();
    expect(reached).toEqual(["a@button"]);
    expect(holder.isActive).toBe(false);
  });

  test("should ignore focus outside the HTML elements and focus while idle", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("tabindex", "0");
    document.body.append(svg);
    const button = add<HTMLButtonElement>("<button>Tamam</button>");
    button.focus();
    expect(holder.isActive).toBe(false);
    holder.holdWhileLoading();
    press(document.body, "a");
    svg.focus();
    expect(holder.isActive).toBe(true);
    expect(queue).toEqual([]);
  });

  test("should hand the keys to the body when the focus is on no HTML element", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("tabindex", "0");
    document.body.append(svg);
    holder.arm();
    press(document.body, "a");
    svg.focus();
    expect(document.activeElement).toBe(svg);
    holder.release();
    flush();
    expect(reached).toEqual(["a@body"]);
  });

  test("should type nothing a handler of the handed key prevented", () => {
    const field = add<HTMLInputElement>("<input>");
    field.addEventListener("keydown", (event) => {
      if (event.key === "a") event.preventDefault();
    });
    holder.arm();
    type(document.body, "ab");
    field.focus();
    flush();
    expect(field.value).toBe("b");
  });

  test("should remove its listeners when disposed", () => {
    holder.arm();
    holder.dispose();
    expect(press(document.body, "a")).toBe(true);
    expect(reached).toEqual(["a@body"]);
    vi.advanceTimersByTime(1000);
    expect(queue).toEqual([]);
  });

  describe("while a screen's code loads", () => {
    test("should hold shortcuts and characters typed outside a field", () => {
      const end = holder.holdWhileLoading();
      expect(holder.isActive).toBe(true);
      expect(press(document.body, "Tab")).toBe(true);
      expect(press(document.body, "n", { metaKey: true })).toBe(false);
      expect(press(document.body, "a")).toBe(false);
      end();
      flush();
      expect(reached).toEqual(["Tab@body", "n@body", "a@body"]);
      expect(holder.isActive).toBe(false);
    });

    test("should let typing into a field that stays through, but hold its shortcuts", () => {
      const field = add<HTMLInputElement>("<input>");
      field.focus();
      holder.holdWhileLoading();
      expect(press(field, "a")).toBe(true);
      expect(press(field, "s", { ctrlKey: true })).toBe(false);
      expect(reached).toEqual(["a@input"]);
    });

    test("should hand on what was held, then the key typed into a field", () => {
      const field = add<HTMLInputElement>("<input>");
      holder.holdWhileLoading();
      press(document.body, "n", { metaKey: true });
      expect(press(field, "x")).toBe(false);
      flush();
      expect(reached).toEqual(["n@body", "x@body"]);
      expect(holder.isActive).toBe(false);
    });

    test("should go on holding keys typed outside a field once one is held", () => {
      holder.holdWhileLoading();
      press(document.body, "a");
      expect(press(document.body, "Tab")).toBe(false);
    });

    test("should hand on the keys when the loaded screen puts the focus anywhere", () => {
      holder.holdWhileLoading();
      press(document.body, "a");
      const button = add<HTMLButtonElement>("<button>Kaydet</button>");
      button.focus();
      flush();
      expect(reached).toEqual(["a@button"]);
    });

    test("should hand on the keys when the loaded screen focuses a field", () => {
      holder.holdWhileLoading();
      press(document.body, "a");
      const field = add<HTMLInputElement>("<input>");
      field.focus();
      flush();
      expect(field.value).toBe("a");
    });

    test("should end only the current hold", () => {
      const first = holder.holdWhileLoading();
      const second = holder.holdWhileLoading();
      press(document.body, "a");
      first();
      expect(holder.isActive).toBe(true);
      expect(queue).toEqual([]);
      second();
      flush();
      expect(reached).toEqual(["a@body"]);
    });

    test("should not end a wait for a field that began meanwhile", () => {
      const end = holder.holdWhileLoading();
      holder.arm();
      // A loading hold does not replace a field's wait either.
      holder.holdWhileLoading();
      press(document.body, "a");
      end();
      expect(holder.isActive).toBe(true);
      const field = add<HTMLInputElement>("<input>");
      field.focus();
      flush();
      expect(field.value).toBe("a");
    });

    test("should end the hold of an idle holder without handing anything", () => {
      const end = holder.holdWhileLoading();
      end();
      expect(holder.isActive).toBe(false);
      end();
      expect(holder.isActive).toBe(false);
    });
  });

  describe("when a handed key opens another screen", () => {
    test("should hold the keys after it until that screen's field has the focus", () => {
      const list = add<HTMLButtonElement>("<button>Liste</button>");
      list.addEventListener("keydown", (event) => {
        if (event.key === "n" && event.metaKey) holder.arm();
      });
      holder.holdWhileLoading();
      press(document.body, "n", { metaKey: true });
      press(document.body, "a");
      list.focus();
      flush();
      expect(reached).toEqual(["n@button"]);
      expect(holder.isActive).toBe(true);
      // Typed while the card mounts: held after "a".
      press(document.body, "b");
      const name = add<HTMLInputElement>("<input>");
      name.focus();
      flush();
      expect(name.value).toBe("ab");
      expect(holder.isActive).toBe(false);
    });

    test("should go on at once when the new screen's field already has the focus", () => {
      const name = add<HTMLInputElement>("<input>");
      const list = add<HTMLButtonElement>("<button>Liste</button>");
      list.addEventListener("keydown", (event) => {
        if (event.key !== "n") return;
        holder.arm();
        name.focus();
      });
      holder.holdWhileLoading();
      press(document.body, "n", { metaKey: true });
      press(document.body, "a");
      list.focus();
      flush();
      expect(name.value).toBe("a");
      expect(holder.isActive).toBe(false);
    });

    test("should not wait for a field the new screen does not have", () => {
      const list = add<HTMLButtonElement>("<button>Liste</button>");
      list.addEventListener("keydown", (event) => {
        if (event.key !== "n") return;
        holder.arm();
        holder.release();
      });
      holder.holdWhileLoading();
      press(document.body, "n", { metaKey: true });
      press(document.body, "a");
      list.focus();
      flush();
      expect(reached).toEqual(["n@button", "a@button"]);
      expect(holder.isActive).toBe(false);
    });

    test("should hold the keys after it while the new screen's code loads", () => {
      let endLoading: () => void = () => undefined;
      const list = add<HTMLButtonElement>("<button>Liste</button>");
      list.addEventListener("keydown", (event) => {
        if (event.key !== "2") return;
        endLoading = holder.holdWhileLoading();
        // A release meanwhile does not drop the loading hold.
        holder.release();
      });
      holder.holdWhileLoading();
      press(document.body, "2", { metaKey: true });
      press(document.body, "a");
      list.focus();
      flush();
      expect(reached).toEqual(["2@button"]);
      expect(holder.isActive).toBe(true);
      endLoading();
      flush();
      expect(reached).toEqual(["2@button", "a@button"]);
      expect(holder.isActive).toBe(false);
    });

    test("should drop a loading hold that ended before the next key", () => {
      const list = add<HTMLButtonElement>("<button>Liste</button>");
      list.addEventListener("keydown", (event) => {
        if (event.key === "2") holder.holdWhileLoading()();
      });
      holder.holdWhileLoading();
      press(document.body, "2", { metaKey: true });
      press(document.body, "a");
      list.focus();
      flush();
      expect(reached).toEqual(["2@button", "a@button"]);
      expect(holder.isActive).toBe(false);
    });

    test("should keep a field's wait when a loading hold begins meanwhile", () => {
      const list = add<HTMLButtonElement>("<button>Liste</button>");
      list.addEventListener("keydown", (event) => {
        if (event.key !== "n") return;
        holder.arm();
        holder.holdWhileLoading()();
      });
      holder.holdWhileLoading();
      press(document.body, "n", { metaKey: true });
      press(document.body, "a");
      list.focus();
      flush();
      expect(reached).toEqual(["n@button"]);
      expect(holder.isActive).toBe(true);
      const name = add<HTMLInputElement>("<input>");
      name.focus();
      flush();
      expect(name.value).toBe("a");
    });

    test("should hold the keys typed while they are being handed over", () => {
      holder.arm();
      press(document.body, "a");
      holder.release();
      expect(press(document.body, "b")).toBe(false);
      flush();
      expect(reached).toEqual(["a@body", "b@body"]);
    });
  });
});

describe("a held key on what the keyboard presses", () => {
  /** Holds `keys` while the screen opens, gives `html` the focus, and hands them over. */
  const handed = (
    html: string,
    keys: readonly (string | [string, KeyboardEventInit])[]
  ) => {
    const element = add<HTMLElement>(html);
    const clicked = vi.fn((event: Event) => event.preventDefault());
    element.addEventListener("click", clicked);
    holder.arm();
    // Something is held already, so that Enter waits its turn too.
    press(document.body, "x");
    for (const key of keys)
      if (typeof key === "string") press(document.body, key);
      else press(document.body, ...key);
    element.focus();
    holder.release();
    flush();
    return clicked;
  };

  test.each([
    ["Enter", "<button>Nakit</button>"],
    [" ", "<button>Nakit</button>"],
    [" ", '<button role="radio">Nakit</button>'],
    ["Enter", '<a href="#x">Aç</a>'],
    [" ", '<input type="checkbox">'],
    [" ", '<input type="radio">'],
    ["Enter", '<input type="submit">'],
  ])("should press it once with %j: %s", (key, html) => {
    expect(handed(html, [key])).toHaveBeenCalledTimes(1);
  });

  test.each<[string, string | [string, KeyboardEventInit]]>([
    ['<input type="checkbox">', "Enter"],
    ['<a href="#x">Aç</a>', " "],
    ['<div tabindex="0">Satır</div>', "Enter"],
    ["<button disabled>Nakit</button>", "Enter"],
    ["<button>Nakit</button>", "a"],
    ["<button>Nakit</button>", ["Enter", { ctrlKey: true }]],
    ["<button>Nakit</button>", ["Enter", { altKey: true }]],
    ["<button>Nakit</button>", ["Enter", { metaKey: true }]],
    ["<button>Nakit</button>", ["Enter", { repeat: true }]],
  ])("should not press %s with %j", (html, key) => {
    expect(handed(html, [key])).not.toHaveBeenCalled();
  });

  test("should tick a check box that has the focus", () => {
    const box = add<HTMLInputElement>('<input type="checkbox">');
    holder.arm();
    press(document.body, " ");
    box.focus();
    holder.release();
    flush();
    expect(box.checked).toBe(true);
  });

  test("should leave a key its own handler took, or that moved the focus, alone", () => {
    const took = (event: KeyboardEvent): void => {
      if (event.key === "Enter") event.preventDefault();
    };
    document.addEventListener("keydown", took);
    expect(handed("<button>Nakit</button>", ["Enter"])).not.toHaveBeenCalled();
    document.removeEventListener("keydown", took);
    const other = add<HTMLButtonElement>("<button>Kart</button>");
    const moves = (event: KeyboardEvent): void => {
      if (event.key === "Enter") other.focus();
    };
    document.addEventListener("keydown", moves);
    expect(handed("<button>Nakit</button>", ["Enter"])).not.toHaveBeenCalled();
    document.removeEventListener("keydown", moves);
  });

  test("should let a button's work end before the next key", () => {
    const button = add<HTMLButtonElement>("<button>Yeni</button>");
    const field = add<HTMLInputElement>("<input>");
    button.addEventListener("click", () => {
      // The dialog it opens takes the focus with its render.
      queue.unshift(() => field.focus());
    });
    holder.arm();
    press(document.body, " ");
    type(document.body, "Ada");
    button.focus();
    holder.release();
    flush();
    expect(field.value).toBe("Ada");
  });
});

describe("createEarlyInput with its defaults", () => {
  test("should listen on the window and hand over two tasks later", () => {
    const own = createEarlyInput();
    try {
      own.arm();
      const field = add<HTMLInputElement>("<input>");
      press(document.body, "a");
      field.focus();
      own.release();
      expect(field.value).toBe("");
      vi.advanceTimersToNextTimer();
      expect(field.value).toBe("");
      vi.advanceTimersToNextTimer();
      expect(field.value).toBe("a");
      expect(own.isActive).toBe(false);
    } finally {
      own.dispose();
    }
  });

  test("should wait five seconds for a field", () => {
    const own = createEarlyInput();
    try {
      own.arm();
      press(document.body, "a");
      vi.advanceTimersByTime(4999);
      expect(own.isActive).toBe(true);
      vi.advanceTimersByTime(1);
      vi.runAllTimers();
      expect(own.isActive).toBe(false);
    } finally {
      own.dispose();
    }
  });
});
