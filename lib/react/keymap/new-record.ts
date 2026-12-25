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

/** A card of the page: `ContentCard`, `TableCard`, a section of settings or rules. */
const CARD = ".hd-card, .hd-settings-page__card";

/** The buttons of the card the focus is in, else all of them. A card in a card asks the outer one too. */
const nearFocus = (
  buttons: readonly HTMLButtonElement[]
): readonly HTMLButtonElement[] => {
  let card = document.activeElement?.closest(CARD);
  while (card) {
    const around = card;
    const near = buttons.filter((button) => around.contains(button));
    if (near.length > 0) return near;
    card = card.parentElement?.closest(CARD);
  }
  return buttons;
};

/**
 * Presses the open screen's own "Yeni …" button, so the key does exactly what the button does. Of
 * several it is the one of the card the focus is in, else the first in reading order that can be
 * pressed (a record's open tab before its next step). `"off"`: there is one and it is greyed;
 * `"none"`: the screen makes nothing new.
 */
const pressNewRecord = (): "pressed" | "off" | "none" => {
  const marked = [...document.querySelectorAll(`[${NEW_RECORD_ATTRIBUTE}]`)];
  const drawn = (isStep: boolean): readonly HTMLButtonElement[] =>
    marked
      .filter((each) => isWholePage(each) === isStep)
      .flatMap(buttonsOf)
      .filter(isDrawn);
  const own = drawn(false);
  // The next step stands for the whole page, so the focus does not choose it.
  const buttons = own.length > 0 ? nearFocus(own) : drawn(true);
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
