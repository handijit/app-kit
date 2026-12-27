import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { flushSync } from "react-dom";

/** What holds an answer in a form: a native control, a drawn one, a picture, a line of a list. */
const HOLDERS =
  "input, textarea, select, [role=combobox], [role=radio], [role=checkbox], [role=switch], [aria-pressed], img, tr, li:not([role])";
/** A press on one of these answers at once, or only opens what is chosen from. */
const CHOICES =
  "input, label, select, textarea, [role], [aria-haspopup], [aria-expanded], [aria-pressed]";
/** On what a form draws about itself: pressing in it answers nothing. */
const FORM_NOTE_ATTRIBUTE = "data-form-note";
/** Keys that move or give up; every other one may answer. */
const MOVES = new Set(["Alt", "Control", "Escape", "Meta", "Shift", "Tab"]);

const nothing = (): void => undefined;

const valueOf = (element: Element): string => {
  if (element instanceof HTMLInputElement) {
    if (element.type === "checkbox" || element.type === "radio")
      return String(element.checked);
    // A day typed by half has no value yet.
    return `${element.value}${element.validity?.badInput === true ? "?" : ""}`;
  }
  if (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  )
    return element.value;
  if (element instanceof HTMLImageElement) return element.src;
  if (element.matches("tr, li")) return "";
  return (
    element.getAttribute("aria-checked") ??
    element.getAttribute("aria-pressed") ??
    element.textContent
  );
};

/** The form as it stands: every answer in it, in order, without those of a dialog over it. */
const read = (form: Element, host: Element | null): string =>
  JSON.stringify(
    Array.from(form.querySelectorAll(HOLDERS))
      .filter((element) => element.closest("dialog") === host)
      .map((element) => [element.tagName, valueOf(element)])
  );

/**
 * Whether the person changed anything in the form around `marker` while it is open: what stands in
 * it is compared with how it stood before their first answer. So a value put back is no change, and
 * neither are the defaults a program fills in nor data that arrives before anything is answered.
 * A chosen file, a drop and a drawing count for good. Lists that open elsewhere and a dialog over
 * the form belong to it: what they bring is the person's answer too.
 */
const useTyped = (
  isOpen: boolean,
  marker: RefObject<HTMLElement | null>
): boolean => {
  const [isTyped, setTyped] = useState(false);
  const evaluate = useRef(nothing);

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    // The marker is drawn in the dialog's form.
    const form = (marker.current as HTMLElement).closest("form") as Element;
    const host = form.closest("dialog");
    let before = read(form, host);
    let isAnswered = false;
    // Something was given that the form cannot be compared for.
    let isGiven = false;
    // A plain button or a dialog over the form may bring its answer later (a file picked by main,
    // a person added and then chosen).
    let isAwaited = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // By an event's own clock, which is not the page's everywhere.
    const { timeStamp: openedAt } = new Event("open");
    /** The key or press that opened the form is still on its way when the form starts to listen. */
    const isOpener = ({ target, timeStamp }: Event): boolean =>
      timeStamp < openedAt && !form.contains(target as Node);

    const update = (): void => {
      const now = read(form, host);
      if (!isAnswered) before = now;
      setTyped(isGiven || (isAnswered && now !== before));
    };
    evaluate.current = update;
    const settle = (): void => {
      timer = undefined;
      update();
      if (!isGiven && !isAwaited && read(form, host) === before)
        isAnswered = false;
    };
    const answer = (target: Element): void => {
      isAnswered = true;
      if (!form.contains(target) || target.closest("dialog") !== host)
        isAwaited = true;
      timer ??= setTimeout(settle, 0);
    };
    /** The dialog's own Vazgeç, ✕ and save answer nothing, nor does reading again. */
    const isOwnFrame = (target: Element): boolean =>
      target.closest(`[${FORM_NOTE_ATTRIBUTE}]`) !== null ||
      (host !== null &&
        !form.contains(target) &&
        target.closest("dialog") === host &&
        target.closest("header, footer") !== null);

    const onBefore = (): void => {
      if (!isAnswered) before = read(form, host);
    };
    const onPointerDown = ({ target }: Event): void => {
      onBefore();
      if (target instanceof HTMLCanvasElement && form.contains(target)) {
        isGiven = true;
        answer(target);
      }
    };
    const onKeyDown = ({ key, target }: KeyboardEvent): void => {
      onBefore();
      // The question is asked by what stands now: an answer may have come without an event.
      if (key === "Escape") flushSync(update);
      else if (!MOVES.has(key) && !isOwnFrame(target as Element))
        answer(target as Element);
    };
    // Reads nothing first: a tick box has already changed when its click is told.
    const onClick = ({ target }: Event): void => {
      const pressed = target as Element;
      if (isOwnFrame(pressed)) {
        // A tick box beside the buttons has not told React yet: drawing now would untick it.
        if (pressed.closest("input, label, select, textarea") === null)
          flushSync(update);
        return;
      }
      const choice = pressed.closest(CHOICES);
      const button = pressed.closest("button");
      if (choice === null && button === null) return;
      if (choice === null || (button !== null && !button.matches(CHOICES)))
        isAwaited = true;
      answer(pressed);
    };
    // Only noted here, compared once the event is over (`settle`): this listener runs before
    // React's, and the browser lets React draw between the two. A state set here would draw what
    // waits in the dialog's owner (a list that arrived) with the field's old value, over what the
    // person has just typed, and React's own listener would then find nothing changed.
    const onValue = ({ target }: Event): void => {
      if (target instanceof HTMLInputElement && target.type === "file")
        isGiven = true;
      answer(target as Element);
    };
    const onDrop = ({ target }: Event): void => {
      isGiven = true;
      answer(target as Element);
    };
    const heard =
      <E extends Event>(listener: (event: E) => void) =>
      (event: E): void => {
        if (!isOpener(event)) listener(event);
      };
    const listeners = [
      ["focusin", onBefore],
      ["pointerdown", heard(onPointerDown)],
      ["keydown", heard(onKeyDown)],
      ["click", heard(onClick)],
      ["input", heard(onValue)],
      ["change", heard(onValue)],
      ["drop", heard(onDrop)],
    ] as const;
    // On the document: a list that opens from a field may be drawn outside the form.
    for (const [type, listener] of listeners)
      document.addEventListener(type, listener as EventListener, true);
    // What comes without an event: data that arrived, a file that was read.
    const observer = new MutationObserver(update);
    observer.observe(form, {
      attributes: true,
      attributeFilter: ["aria-checked", "aria-pressed", "src", "value"],
      characterData: true,
      childList: true,
      subtree: true,
    });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      for (const [type, listener] of listeners)
        document.removeEventListener(type, listener as EventListener, true);
      evaluate.current = nothing;
      setTyped(false);
    };
  }, [isOpen, marker]);

  // A save that failed, a value the program set: read again when the dialog is drawn again.
  useEffect(() => {
    evaluate.current();
  });
  return isTyped;
};

export { FORM_NOTE_ATTRIBUTE, useTyped };
