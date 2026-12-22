import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

import { isTypingTarget } from "../../early-input/early-input";
import { hasOpenDialog } from "../../platform/has-open-dialog";

/** How long after a dialog closes its opener may still be given the focus (milliseconds). */
const GIVING_BACK_MS = 500;

/** Whether the focus is nowhere: a button that went off or left the page kept it. */
const isLost = (element: Element | null): boolean =>
  element === null || element === document.body || element.matches(":disabled");

/**
 * Keeps the scan bar ready for the reader. The focus goes to it when it is drawn (`isReady`), when
 * a dialog, a drawer or a menu closes, and when what had the focus is gone (a notice, a paid
 * sale's button). Another field somebody types in keeps the focus. Answers `giveBack`, for work
 * that ends with the scan bar.
 */
const useScanFocus = (
  scan: RefObject<HTMLInputElement | null>,
  isReady: boolean
): (() => void) => {
  /**
   * Until when the focus is the scan bar's, whoever is given it: a dialog that closes may give it to
   * the button it was opened from a moment later. The user's next key or click ends it.
   */
  const owedUntil = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const look = useCallback((): void => {
    if (hasOpenDialog()) {
      owedUntil.current = Number.POSITIVE_INFINITY;
      return;
    }
    const now = performance.now();
    owedUntil.current = Math.min(owedUntil.current, now + GIVING_BACK_MS);
    const { activeElement } = document;
    if (
      (now < owedUntil.current || isLost(activeElement)) &&
      !isTypingTarget(activeElement)
    )
      scan.current?.focus();
  }, [scan]);
  const settle = useCallback((): void => {
    // Noted at once: a dialog may be closed again before the look below.
    if (hasOpenDialog()) owedUntil.current = Number.POSITIVE_INFINITY;
    clearTimeout(timer.current);
    // After what is on its way: a dialog that opens, a button that goes off, a trap that ends.
    timer.current = setTimeout(look, 0);
  }, [look]);

  useEffect(() => {
    if (!isReady) return undefined;
    owedUntil.current = Number.POSITIVE_INFINITY;
    look();
    // A dialog comes and goes with its element, or stays on the page and has `open` while it is.
    const watch = new MutationObserver(settle);
    watch.observe(document.body, {
      attributeFilter: ["open"],
      childList: true,
      subtree: true,
    });
    const onUse = (): void => {
      if (!hasOpenDialog()) owedUntil.current = 0;
    };
    window.addEventListener("focusin", settle);
    window.addEventListener("keydown", onUse, true);
    window.addEventListener("pointerdown", onUse, true);
    return () => {
      window.removeEventListener("focusin", settle);
      window.removeEventListener("keydown", onUse, true);
      window.removeEventListener("pointerdown", onUse, true);
      watch.disconnect();
      clearTimeout(timer.current);
    };
  }, [isReady, look, settle]);

  return useCallback(() => {
    owedUntil.current = Number.POSITIVE_INFINITY;
    settle();
  }, [settle]);
};

export { useScanFocus };
