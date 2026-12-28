/** Px left between the strip and what is scrolled above it: the focus ring and a line of help. */
const GAP = 16;

const FIELDS =
  'input:not([type="hidden"]), select, textarea, [role="combobox"]';

/** The strips standing at the foot of each scrolling box, and the height each one covers. */
const strips = new WeakMap<HTMLElement, Map<HTMLElement, number>>();

/** The box that scrolls `element`: the nearest ancestor with a scroll of its own, else the page. */
const scrollerOf = (element: HTMLElement): HTMLElement => {
  let box = element.parentElement;
  while (box !== null) {
    if (/^(auto|scroll)$/.test(getComputedStyle(box).overflowY)) return box;
    box = box.parentElement;
  }
  return document.documentElement;
};

// The stylesheet turns the room into the box's scroll padding (`[data-app-footer-room]`).
const writeRoom = (
  scroller: HTMLElement,
  heights: ReadonlyMap<HTMLElement, number>
): void => {
  if (heights.size === 0) {
    scroller.removeAttribute("data-app-footer-room");
    scroller.style.removeProperty("--app-footer-room");
    return;
  }
  // A sticky strip stands inside the box's own bottom padding.
  const padding = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
  const room = Math.ceil(Math.max(...heights.values()) + padding) + GAP;
  scroller.setAttribute("data-app-footer-room", "");
  scroller.style.setProperty("--app-footer-room", `${String(room)}px`);
};

const setStrip = (
  scroller: HTMLElement,
  footer: HTMLElement,
  height: number
): void => {
  const heights = strips.get(scroller) ?? new Map<HTMLElement, number>();
  strips.set(scroller, heights);
  if (height > 0) heights.set(footer, height);
  else heights.delete(footer);
  writeRoom(scroller, heights);
};

/** The fields a change of the screen brought in. */
const addedFields = (changes: readonly MutationRecord[]): HTMLElement[] =>
  changes
    .flatMap((change) => [...change.addedNodes])
    .filter((node) => node instanceof HTMLElement)
    .flatMap((node) => [
      ...(node.matches(FIELDS) ? [node] : []),
      ...node.querySelectorAll<HTMLElement>(FIELDS),
    ]);

/**
 * A field that comes up under the strip while a person types in another one ("Fark nedeni" once
 * the counted money differs) is scrolled above it: nothing else would tell them it is there. The
 * field they are in stays in view, or nothing moves.
 */
const revealAdded = (
  footer: HTMLElement,
  scroller: HTMLElement,
  changes: readonly MutationRecord[]
): void => {
  const typing = document.activeElement;
  if (typing === null || !typing.matches(FIELDS)) return;
  const fields = addedFields(changes);
  if (fields.includes(typing as HTMLElement)) return;
  const line = footer.getBoundingClientRect().top;
  // A row of a list with a scroll of its own is that list's to show.
  const hidden = fields.find(
    (field) =>
      field.getBoundingClientRect().bottom > line &&
      scrollerOf(field) === scroller
  );
  if (hidden === undefined) return;
  const distance = hidden.getBoundingClientRect().bottom + GAP - line;
  const top = Math.max(0, scroller.getBoundingClientRect().top);
  if (typing.getBoundingClientRect().top - distance < top) return;
  hidden.scrollIntoView({ block: "nearest" });
};

/**
 * Keeps what is scrolled to above a strip that sticks to the foot: the box that scrolls gets the
 * strip's height as scroll padding, so a field reached by Tab, by a refusal or by the browser never
 * stops under it. A bar that does not stick covers nothing and is left alone. Answers the undo.
 */
const keepAboveFooter = (footer: HTMLElement): (() => void) => {
  let scroller = scrollerOf(footer);
  const measure = (): void => {
    const next = scrollerOf(footer);
    if (next !== scroller) setStrip(scroller, footer, 0);
    scroller = next;
    const isSticky = getComputedStyle(footer).position === "sticky";
    setStrip(
      scroller,
      footer,
      isSticky ? footer.getBoundingClientRect().height : 0
    );
  };
  // What is in the strip is always in view: its buttons take the padding back.
  footer.setAttribute("data-app-footer", "");
  measure();
  const sizes =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  sizes?.observe(footer);
  const screen = new MutationObserver((changes) => {
    if (strips.get(scroller)?.has(footer) === true)
      revealAdded(footer, scroller, changes);
  });
  if (footer.parentElement !== null)
    screen.observe(footer.parentElement, { childList: true, subtree: true });
  return () => {
    sizes?.disconnect();
    screen.disconnect();
    setStrip(scroller, footer, 0);
  };
};

export { keepAboveFooter };
