import { hasOpenSurface } from "@handijitcom/ui";

/** A full-window surface drawn outside `@handijitcom/ui`'s stack: a product tour, a lock screen, a native dialog. */
const DIALOG_SELECTOR = 'dialog[open], div[role="dialog"][aria-modal="true"]';

type HasOpenDialogOptions = {
  /** Where to look for surfaces drawn outside `@handijitcom/ui` (default `document`). */
  root?: ParentNode;
};

/**
 * True while a surface that owns the keyboard is open, so a screen's shortcuts (⌘S, ⌘N, F2…)
 * yield to it: anything `@handijitcom/ui`'s `hasOpenSurface()` counts (a modal, a drawer, the
 * command palette, an open popover), and a modal `div[role="dialog"][aria-modal="true"]` drawn by
 * something else (a product tour's card, a lock screen), and since 8.19.2 an open native `<dialog>`
 * (a program's own whole screen). A non-modal `role="dialog"` (a popover outside ui) is not one, nor is a visible toast or tooltip: since ui 2.3 neither joins
 * `hasOpenSurface()`, which in 2.2 made ⌘S do nothing for seconds after every notice.
 */
const hasOpenDialog = ({ root }: HasOpenDialogOptions = {}): boolean => {
  if (hasOpenSurface()) return true;
  const scope = root ?? (typeof document === "undefined" ? null : document);
  return scope !== null && scope.querySelector(DIALOG_SELECTOR) !== null;
};

export type { HasOpenDialogOptions };
export { hasOpenDialog };
