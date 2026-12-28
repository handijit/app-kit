/** Whether an element is on view: not hidden, and not in a tab behind the open one. */
const isDrawn = (element: Element): boolean =>
  element.closest("[hidden], [inert], [aria-hidden='true']") === null &&
  // jsdom has no layout and no `checkVisibility`.
  (element as Partial<HTMLElement>).checkVisibility?.() !== false;

export { isDrawn };
