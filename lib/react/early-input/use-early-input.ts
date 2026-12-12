import { useEffect, useLayoutEffect } from "react";

import { armEarlyInput, releaseEarlyInput } from "./early-input-store";

/**
 * Arms the holder of early keys when a screen that takes typing opens, in a layout effect of
 * the render the move caused, before the next key (Back, the sidebar, a guarded move carried
 * out); any other screen hands on what was held. `identity` is the screen's identity (the
 * route's `createRouteIdentity` key), `takesInput` whether it opens to be typed into. The moves
 * of `createNavigation({ takesEarlyInput })` arm at once, in the task of the key that moved.
 */
const useEarlyInput = (identity: string, takesInput: boolean): void => {
  useLayoutEffect(() => {
    if (takesInput) armEarlyInput();
    else releaseEarlyInput();
  }, [identity, takesInput]);
};

/**
 * A screen that was armed for but drew no field to type into (an approved document, a count
 * with nothing to read) hands the held keys on at once instead of after the time limit.
 */
const useReleaseEarlyInput = (hasNoField: boolean): void => {
  useEffect(() => {
    if (hasNoField) releaseEarlyInput();
  }, [hasNoField]);
};

export { useEarlyInput, useReleaseEarlyInput };
