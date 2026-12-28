import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { RefCallback } from "react";

import { keepAboveFooter } from "./footer-room";

type RegisterFooter = (element: HTMLElement) => () => void;

const FooterClearanceContext = createContext<RegisterFooter | null>(null);

/** Px from the window's bottom that the notices reach: three of them. */
const NOTICE_REACH = 260;

/**
 * Px from the window's bottom to the highest footer top in view; a boxless footer takes none, and
 * neither does one the notices do not reach (the actions under a short document).
 */
const clearanceOf = (
  elements: Iterable<HTMLElement>,
  viewportHeight: number
): number => {
  let clearance = 0;
  for (const element of elements) {
    const box = element.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue;
    if (viewportHeight - box.bottom > NOTICE_REACH) continue;
    clearance = Math.max(
      clearance,
      Math.min(viewportHeight, viewportHeight - box.top)
    );
  }
  return Math.ceil(clearance);
};

// A footer moves when it or its screen changes size.
const watchedOf = (element: HTMLElement): HTMLElement[] =>
  element.parentElement === null ? [element] : [element, element.parentElement];

/** The shell's footers and their room, measured a frame after any resize, scroll or change. */
const useFooterRegistry = (): {
  register: RegisterFooter;
  clearance: number;
} => {
  const [clearance, setClearance] = useState(0);
  const elements = useRef(new Set<HTMLElement>());
  const frame = useRef(0);
  const observer = useRef<ResizeObserver | null>(null);

  const schedule = useCallback((): void => {
    if (frame.current !== 0) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      setClearance(clearanceOf(elements.current, window.innerHeight));
    });
  }, []);

  useEffect(() => {
    observer.current =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    for (const element of elements.current)
      for (const watched of watchedOf(element))
        observer.current?.observe(watched);
    window.addEventListener("resize", schedule);
    // Captured: scroll does not bubble, and a sticky bar moves with its list.
    document.addEventListener("scroll", schedule, true);
    schedule();
    return () => {
      observer.current?.disconnect();
      observer.current = null;
      window.removeEventListener("resize", schedule);
      document.removeEventListener("scroll", schedule, true);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [schedule]);

  const register = useCallback<RegisterFooter>(
    (element) => {
      elements.current.add(element);
      const watched = watchedOf(element);
      for (const target of watched) observer.current?.observe(target);
      schedule();
      return () => {
        elements.current.delete(element);
        for (const target of watched) observer.current?.unobserve(target);
        schedule();
      };
    },
    [schedule]
  );

  return { register, clearance };
};

/**
 * A `ref` for a screen's action bar: inside `AppShell` the notices stand above it while it is
 * drawn (`Page`'s `footer` and `DocumentEditor`'s actions use it). In a shell or not, a bar that
 * sticks to the foot never covers the field that is scrolled to.
 */
const useFooterClearance = <
  T extends HTMLElement = HTMLElement,
>(): RefCallback<T> => {
  const register = useContext(FooterClearanceContext);
  return useCallback(
    (element: T | null) => {
      // An answer is given back, so React ends with it and never calls again with null.
      const bar = element as T;
      const unregister = register?.(bar);
      const release = keepAboveFooter(bar);
      return () => {
        unregister?.();
        release();
      };
    },
    [register]
  );
};

export type { RegisterFooter };
export {
  clearanceOf,
  FooterClearanceContext,
  useFooterClearance,
  useFooterRegistry,
};
