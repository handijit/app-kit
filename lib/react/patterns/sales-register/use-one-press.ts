import { useCallback, useRef } from "react";

/** A second press this soon after a payment is the same press (milliseconds). */
const SAME_PRESS_MS = 400;

type Work = () => void | Promise<void>;

/**
 * One payment at a time: a press while one is on its way, or just after it, is not another one.
 * `onDone` runs after each.
 */
const useOnePress = (onDone: () => void): ((work: Work) => void) => {
  const isBusy = useRef(false);
  const lastAt = useRef(Number.NEGATIVE_INFINITY);
  return useCallback(
    (work: Work): void => {
      if (isBusy.current || performance.now() - lastAt.current < SAME_PRESS_MS)
        return;
      const settled = (): void => {
        isBusy.current = false;
        lastAt.current = performance.now();
        onDone();
      };
      isBusy.current = true;
      let answer: void | Promise<void> = undefined;
      try {
        answer = work();
      } finally {
        // What fails stays the program's to say, thrown or rejected.
        if (answer instanceof Promise) void answer.finally(settled);
        else settled();
      }
    },
    [onDone]
  );
};

export { useOnePress };
