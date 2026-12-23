const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLInputElement &&
    ![
      "checkbox",
      "radio",
      "button",
      "submit",
      "reset",
      "range",
      "color",
    ].includes(target.type)) ||
  (target instanceof HTMLElement && target.isContentEditable);

/** Back's keys: Alt+←, not while text is typed, and ⌘[. */
const isBackKey = (event: KeyboardEvent): boolean =>
  (event.altKey &&
    !event.metaKey &&
    !event.ctrlKey &&
    event.key === "ArrowLeft" &&
    !isEditable(event.target)) ||
  (event.metaKey && !event.altKey && event.key === "[");

export { isBackKey };
