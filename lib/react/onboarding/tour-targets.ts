/**
 * The targets a program's guided tours point at (TASARIM §11 "Rehber turları"): a step's element
 * found by what the user reads, never by an internal id.
 */

import { isDrawn } from "../platform/is-drawn";

/** A tour step's target: the element, or null while it is not on the screen. */
type TourTarget = () => Element | null;

/** An element's name: its label (an icon button's), else its visible text, spaces folded. */
const textOf = (element: Element): string =>
  (element.getAttribute("aria-label") ?? element.textContent)
    .replace(/\s+/g, " ")
    .trim();

/** The elements of `selector`, the tour's own card and the tabs behind the open one left out. */
const outsideTour = (selector: string): Element[] =>
  [...document.querySelectorAll(selector)].filter(
    (element) => element.closest("[data-ui-tour]") === null && isDrawn(element)
  );

/** The first element of `selector` whose visible text is `name`. */
const named =
  (selector: string, name: string): TourTarget =>
  () =>
    outsideTour(selector).find((element) => textOf(element) === name) ?? null;

/** The targets of app-kit's screens. */
const tourTargets = Object.freeze({
  /** A menu item by its name. */
  menu: (name: string): TourTarget => named("nav a, nav button", name),
  /** A screen's action by its name: in the top bar or on the page (its own actions, a record's header, a list's ⋯). */
  action: (name: string): TourTarget =>
    named(
      ".hd-shell-bar__end button, .hd-page__actions button, .hd-tpl button",
      name
    ),
  /** A button anywhere on the page by its name. */
  button: (name: string): TourTarget => named("button", name),
  /** A tab by its name; the count after it ("Kalemler2") is left out. */
  tab:
    (name: string): TourTarget =>
    () =>
      outsideTour('[role="tab"]').find((element) => {
        const text = textOf(element);
        return text.startsWith(name) && /^\d*$/.test(text.slice(name.length));
      }) ?? null,
  /**
   * A list's first row: its first cell, or the record's link in it, opens the record. A cell typed in its
   * place (a part's code) opens itself, so the first one that is not is taken.
   */
  firstRow: (): Element | null => {
    const cell =
      outsideTour('tbody tr[data-row-index="0"] td').find(
        (each) => each.querySelector("[data-ui-cell-stop]") === null
      ) ?? null;
    return cell?.querySelector("button, a") ?? cell;
  },
  /** A list's first row, whole: what a step asking for a click on the row points at. */
  listRow: (): Element | null =>
    outsideTour('tbody tr[data-row-index="0"]')[0] ?? null,
  /** A record page's header: its name, its state and its balance. */
  recordHeader: ".hd-tpl--record > header",
  /** A record page's next step: the last button of its header ("Tamamla", "Fatura kes" …). */
  nextStep: (): Element | null =>
    outsideTour(".hd-tpl--record > header button").at(-1) ?? null,
  /** A list's search box by its placeholder. */
  search:
    (placeholder: string): TourTarget =>
    () =>
      outsideTour("input").find(
        (element) => element.getAttribute("placeholder") === placeholder
      ) ?? null,
  /** A column's heading by its name. */
  column: (name: string): TourTarget => named("th", name),
});

export type { TourTarget };
export { outsideTour, tourTargets };
