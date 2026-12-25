import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { ReactElement, ReactNode } from "react";

import { useInShell } from "../shell/shell-bar";

/** The small lists drawn in a `ListPage`'s panel at this moment. */
type PanelLists = {
  count: number;
  /** Counts one more list until the answer is called. */
  add: () => () => void;
};

const PanelListsContext = createContext<PanelLists | null>(null);

/** A `ListPage`'s panel: it knows how many small lists stand in it. */
const PanelListsProvider = ({
  children,
}: {
  children: ReactNode;
}): ReactElement => {
  const [count, setCount] = useState(0);
  const add = useCallback(() => {
    setCount((lists) => lists + 1);
    return () => setCount((lists) => lists - 1);
  }, []);
  const lists = useMemo(() => ({ count, add }), [count, add]);
  return (
    <PanelListsContext.Provider value={lists}>
      {children}
    </PanelListsContext.Provider>
  );
};

/** The right end of the heading of the section card around, or null outside one. */
const SectionToolsContext = createContext<HTMLElement | null>(null);

/**
 * Where a small list's "Yeni …" stands. `"bar"`: the top bar, as the page's primary, for the only
 * list of a `ListPage`'s panel. An element: the right end of its own section's heading, for one of
 * several in the panel (one primary per view, TASARIM §8). `"card"`: above its table. Only the
 * lists that are drawn count: one a right or a setting hides does not.
 */
const useListActionPlace = (): "bar" | "card" | HTMLElement => {
  const isInShell = useInShell();
  const lists = useContext(PanelListsContext);
  const section = useContext(SectionToolsContext);
  const add = lists?.add;
  // Before the paint: three lists never show three primaries, not for a frame.
  useLayoutEffect(() => add?.(), [add]);
  if (lists === null || lists.count === 0) return "card";
  if (lists.count === 1) return isInShell ? "bar" : "card";
  return section ?? "card";
};

export { PanelListsProvider, SectionToolsContext, useListActionPlace };
