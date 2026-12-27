import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Brings the failed reads' block into sight once, when it appears: in a form longer than its window
 * all that was seen was a greyed button. Not again while it stands there or is being read again; the
 * focus and what is typed stay where they are. `heldAt`: the step it holds, which brings it again.
 */
const useFailureInSight = (
  isShown: boolean,
  heldAt: number | null = null
): RefObject<HTMLDivElement | null> => {
  const block = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isShown) block.current?.scrollIntoView({ block: "nearest" });
  }, [isShown]);
  useEffect(() => {
    if (heldAt !== null) block.current?.scrollIntoView({ block: "nearest" });
  }, [heldAt]);
  return block;
};

export { useFailureInSight };
