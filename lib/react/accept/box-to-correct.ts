import { useCallback, useEffect, useRef } from "react";

/** A box that is typed in; a tick or a choice has no text to select. */
const isTextBox = (
  target: unknown
): target is HTMLInputElement | HTMLTextAreaElement =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement &&
    !["button", "checkbox", "file", "radio", "submit"].includes(target.type));

/** The box a question names (`details.field`), in the dialog on top when one is open. */
const namedBox = (name: string): HTMLElement | undefined => {
  const root = [...document.querySelectorAll("dialog[open]")].at(-1);
  return [
    ...(root ?? document).querySelectorAll<HTMLElement>(
      "[name], [data-testid]"
    ),
  ].find(
    (box) =>
      box.getAttribute("name") === name ||
      box.dataset["testid"] === `field-${name}`
  );
};

/**
 * Takes the person back to the box a question is about, its text selected: what is typed next
 * replaces it. That is the box the question names, else the last one they were in.
 */
const useBoxToCorrect = (): ((name: string | null) => void) => {
  const last = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onFocus = ({ target }: FocusEvent): void => {
      if (isTextBox(target)) last.current = target;
    };
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("focusin", onFocus);
    };
  }, []);
  return useCallback((name) => {
    const box = (name === null ? undefined : namedBox(name)) ?? last.current;
    if (box?.isConnected !== true) return;
    box.focus();
    if (isTextBox(box)) box.select();
  }, []);
};

export { useBoxToCorrect };
