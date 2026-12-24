import type { StatusTabItem } from "@handijitcom/ui";
import { createContext, useContext, useEffect, useState } from "react";

/** The last counts of every list's tabs, by the list and the tab. */
type TabCounts = Map<string, number>;

/**
 * 8.17: `AppKitProvider` keeps the counts, so a list opened again (another tab's page, the way back
 * from a record) starts with the numbers it last showed.
 */
const TabCountsContext = createContext<TabCounts | null>(null);

/**
 * The tabs with the counts to draw. While the list loads again its last known counts stay, so the
 * tabs neither narrow nor jump; the first time, and after an error, a count is `null`: ui keeps its
 * room and draws no number, never a false "0". A tab without a count stays without one.
 */
const useTabCounts = (
  list: string,
  items: readonly StatusTabItem[],
  state: { isLoading: boolean; isFailed: boolean }
): readonly StatusTabItem[] => {
  const [own] = useState<TabCounts>(() => new Map());
  const counts = useContext(TabCountsContext) ?? own;
  const keyOf = (id: string): string => `${list}\n${id}`;
  const isKnown = !state.isLoading && !state.isFailed;
  useEffect(() => {
    if (!isKnown) return;
    for (const { id, count } of items)
      if (typeof count === "number") counts.set(keyOf(id), count);
  });
  return items.map((item) => {
    if (item.count === undefined) return item;
    if (state.isFailed) return { ...item, count: null };
    if (isKnown && item.count !== null) return item;
    return { ...item, count: counts.get(keyOf(item.id)) ?? null };
  });
};

export type { TabCounts };
export { TabCountsContext, useTabCounts };
