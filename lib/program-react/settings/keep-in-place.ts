/** What a person does next: from then on the page is theirs to move. */
const NEXT_MOVES = ["pointerdown", "wheel", "keydown"] as const;

/** How long a page may take to settle in its new size. */
const SETTLE_MS = 1_000;

/** Where an element stands in the window, in the screen's own pixels: the page's own change with its size. */
const placeOf = (element: Element): number =>
  element.getBoundingClientRect().top * window.devicePixelRatio;

const scrollerOf = (element: Element): Element => {
  let parent = element.parentElement;
  while (parent !== null) {
    const { overflowY } = getComputedStyle(parent);
    if (
      /auto|scroll/.test(overflowY) &&
      parent.scrollHeight > parent.clientHeight
    )
      return parent;
    parent = parent.parentElement;
  }
  return document.documentElement;
};

/**
 * Holds an element where it is in the window while the page changes size around it, so the button just
 * pressed stays under the pointer; the person's next press, wheel or key lets go. Call it before the change.
 */
const keepInPlace = (element: Element): void => {
  const before = placeOf(element);
  const hold = (): void => {
    const moved = (placeOf(element) - before) / window.devicePixelRatio;
    if (Math.abs(moved) >= 1) scrollerOf(element).scrollTop += moved;
  };
  // The page is laid out anew more than once: its columns answer the new width a moment later.
  const watcher = new ResizeObserver(hold);
  watcher.observe(document.documentElement);
  watcher.observe(element);
  window.addEventListener("resize", hold);
  const letGo = (): void => {
    clearTimeout(settled);
    watcher.disconnect();
    window.removeEventListener("resize", hold);
    for (const move of NEXT_MOVES)
      window.removeEventListener(move, letGo, true);
  };
  const settled = setTimeout(() => {
    hold();
    letGo();
  }, SETTLE_MS);
  for (const move of NEXT_MOVES) window.addEventListener(move, letGo, true);
};

export { keepInPlace, SETTLE_MS };
