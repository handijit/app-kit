import { ConfirmDialog, Tour } from "@handijitcom/ui";
import type { TourStep, TourTarget } from "@handijitcom/ui";
import type { RouteLike } from "@handijitcom/app-kit";
import { useContext } from "react";
import type { ReactElement } from "react";

import { NavigationContext } from "../navigation/navigation-context";
import { useAppKit } from "../provider/app-kit-provider";
import { outsideTour } from "./tour-targets";

/**
 * A step of a guided tour (4.4, TASARIM §11 "Rehber turları"): ui's `TourStep` and, when it is on
 * another screen, the route that brings that screen up first.
 */
/** What a step's `open` clicks: a selector, or a getter read when the screen is up. */
type OpenTarget = Exclude<TourTarget, null>;

type GuidedTourStep<Route> = Omit<TourStep, "onEnter"> & {
  /**
   * The screen of the step: the tour opens it, then points at the step's target there. A screen left open on
   * another section is on the one the route names, else on its first; what is half written in it stays.
   */
  route?: Route;
  /**
   * 4.5: a record's page has no route of its own a tour could know (its id is the user's data).
   * The element the tour clicks, once the route's screen is up, to bring the step's screen up as
   * the user would: a list's first row opens its record. Looked for until `TOUR_OPEN_WAIT_MS`;
   * not there (an empty list), nothing is clicked and the step's target counts as missing.
   */
  open?: OpenTarget;
};

/** A guided tour: the general one, or one per main task (`ux/<program>.md` §2). */
type GuidedTour<Route> = {
  id: string;
  /** Its name in Yardım ("Yeni araç kabul et"). */
  title: string;
  /** One sentence under the name. */
  summary?: string;
  steps: readonly GuidedTourStep<Route>[];
};

/** How long a step's `open` element is looked for after its route is asked for (ms). */
const TOUR_OPEN_WAIT_MS = 2500;
const OPEN_POLL_MS = 50;

/**
 * The element a target names, or null (a getter that throws finds nothing: a tour never breaks). A
 * selector names the first one on view: a tab left open behind may hold another like it.
 */
const elementOf = (target: OpenTarget): Element | null => {
  try {
    return typeof target === "string"
      ? (outsideTour(target)[0] ?? null)
      : (target() ?? null);
  } catch {
    return null;
  }
};

/**
 * Clicks the target once it is there. The first look waits a frame: the route's screen replaces
 * the one before it, whose elements could otherwise match.
 */
const clickWhenPresent = (target: OpenTarget): void => {
  const since = Date.now();
  const look = (): void => {
    const element = elementOf(target);
    if (element instanceof HTMLElement) {
      element.click();
      return;
    }
    if (Date.now() - since < TOUR_OPEN_WAIT_MS) {
      window.setTimeout(look, OPEN_POLL_MS);
    }
  };
  window.setTimeout(look, OPEN_POLL_MS);
};

/**
 * A tour's steps for ui's `Tour`: a step with a route opens its screen when the tour gets there,
 * and a step with `open` then clicks its way to the record's page.
 */
const tourSteps = <Route,>(
  tour: GuidedTour<Route>,
  onNavigate: (route: Route) => void
): TourStep[] =>
  tour.steps.map(({ route, open, target, ...step }) => {
    const aimed = {
      ...step,
      target: target === null ? null : () => elementOf(target),
    };
    return route === undefined && open === undefined
      ? aimed
      : {
          ...aimed,
          onEnter: () => {
            if (route !== undefined) onNavigate(route);
            if (open !== undefined) clickWhenPresent(open);
          },
        };
  });

type GuidedTourRunnerProps<Route> = {
  /** The tour shown, or null for none. */
  tour: GuidedTour<Route> | null;
  onNavigate: (route: Route) => void;
  onClose: () => void;
};

/** Runs one guided tour over the program's screens, step by step (ui's `Tour`). */
const GuidedTourRunner = <Route,>({
  tour,
  onNavigate,
  onClose,
}: GuidedTourRunnerProps<Route>): ReactElement | null => {
  const reset = useContext(NavigationContext)?.reset;
  return tour === null ? null : (
    <Tour
      key={tour.id}
      steps={tourSteps(tour, (route) => {
        reset?.(route as RouteLike);
        onNavigate(route);
      })}
      isOpen
      onClose={onClose}
      testId="guided-tour"
    />
  );
};

type TourOfferProps = {
  isOpen: boolean;
  onStart: () => void;
  onLater: () => void;
};

/** The first start's offer of the general tour: once, "Turu başlat" or "Sonra". */
const TourOffer = ({
  isOpen,
  onStart,
  onLater,
}: TourOfferProps): ReactElement => {
  const words = useAppKit().labels.templates.tours;
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onLater}
      onConfirm={onStart}
      title={words.offerTitle}
      description={words.offerText}
      confirmLabel={words.offerStart}
      cancelLabel={words.offerLater}
      variant="neutral"
    />
  );
};

export type { GuidedTour, GuidedTourRunnerProps, GuidedTourStep };
export { GuidedTourRunner, TOUR_OPEN_WAIT_MS, TourOffer, tourSteps };
