/** What a button that makes a new record is marked with; the value is the label inside, or empty on the button itself. */
const NEW_RECORD_ATTRIBUTE = "data-new-record";

/** An action as far as Ctrl+N asks. */
type NewRecordAction = {
  label: string;
  /** 8.19: whether Ctrl+N presses it ("İzin yaz"). Default: a label that begins with "Yeni". */
  isNew?: boolean;
};

/** Whether an action makes a new record: it says so, or its label begins with "Yeni". */
const isNewRecordAction = ({ label, isNew }: NewRecordAction): boolean =>
  isNew ?? /^yeni\s/iu.test(label);

const isDrawn = (element: Element): boolean =>
  element.closest("[hidden], [inert], [aria-hidden='true']") === null &&
  // jsdom has no layout and no `checkVisibility`.
  (element as Partial<HTMLElement>).checkVisibility?.() !== false;

/** A record's next step stands for the whole page: the open tab's own button goes before it. */
const isWholePage = (marked: Element): boolean =>
  !(marked instanceof HTMLButtonElement);

const buttonsOf = (marked: Element): readonly HTMLButtonElement[] => {
  if (marked instanceof HTMLButtonElement) return [marked];
  const label = marked.getAttribute(NEW_RECORD_ATTRIBUTE);
  return [...marked.querySelectorAll("button")]
    .filter(({ textContent }) => textContent.trim() === label)
    .slice(0, 1);
};

/**
 * Presses the open screen's own "Yeni …" button, the first in reading order that can be pressed (a
 * record's open tab before its next step), so the key does exactly what the button does. `"off"`: there is one and it is greyed; `"none"`: the
 * screen makes nothing new.
 */
const pressNewRecord = (): "pressed" | "off" | "none" => {
  const marked = [...document.querySelectorAll(`[${NEW_RECORD_ATTRIBUTE}]`)];
  const buttons = marked
    .toSorted((a, b) => Number(isWholePage(a)) - Number(isWholePage(b)))
    .flatMap(buttonsOf)
    .filter(isDrawn);
  const open = buttons.find(
    (button) =>
      !button.disabled && button.getAttribute("aria-disabled") !== "true"
  );
  if (open !== undefined) {
    open.click();
    return "pressed";
  }
  return buttons.length > 0 ? "off" : "none";
};

export type { NewRecordAction };
export { isNewRecordAction, NEW_RECORD_ATTRIBUTE, pressNewRecord };
