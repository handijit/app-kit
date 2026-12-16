import { ConfirmDialog, Tour } from "@handijitcom/ui";
import type { TourStep } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

/**
 * A step of a guided tour (4.4, TASARIM §11 "Rehber turları"): ui's `TourStep` and, when it is on
 * another screen, the route that brings that screen up first.
 */
type GuidedTourStep<Route> = Omit<TourStep, "onEnter"> & {
  /** The screen of the step: the tour opens it, then points at the step's target there. */
  route?: Route;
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

/** A tour's steps for ui's `Tour`: a step with a route opens its screen when the tour gets there. */
const tourSteps = <Route,>(
  tour: GuidedTour<Route>,
  onNavigate: (route: Route) => void
): TourStep[] =>
  tour.steps.map(({ route, ...step }) =>
    route === undefined ? step : { ...step, onEnter: () => onNavigate(route) }
  );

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
}: GuidedTourRunnerProps<Route>): ReactElement | null =>
  tour === null ? null : (
    <Tour
      key={tour.id}
      steps={tourSteps(tour, onNavigate)}
      isOpen
      onClose={onClose}
      testId="guided-tour"
    />
  );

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
export { GuidedTourRunner, TourOffer, tourSteps };
