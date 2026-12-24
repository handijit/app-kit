import type { StatusTabItem } from "@handijitcom/ui";
import { createContext, useContext, useEffect, useState } from "react";

/** The last counts of every list's tabs, by the list and the tab. */
type TabCounts = Map<string, number>;

/**
 * 8.17: `AppKitProvider` keeps the counts, so a list opened again (another tab's page, the way back
 * from a record) starts with the numbers it last showed.
 */
const TabCountsContext = createContext<TabCounts | null>(null);

/** The computer keeps how many digits a count had (8.18), never the count: "Tüm verileri sil" clears it. */
const DIGITS_KEY = "hd-tab-digits";
/** The room ui keeps by itself. */
const USUAL_DIGITS = 2;

const readDigits = (): Record<string, number> => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(DIGITS_KEY) ?? "{}");
    return typeof kept === "object" && kept !== null
      ? (kept as Record<string, number>)
      : {};
  } catch {
    // No storage, or one written over: the tabs keep ui's own room.
    return {};
  }
};

const keepDigits = (key: string, count: number): void => {
  const digits = String(count).length;
  const kept = readDigits();
  if ((kept[key] ?? USUAL_DIGITS) === Math.max(digits, USUAL_DIGITS)) return;
  try {
    localStorage.setItem(
      DIGITS_KEY,
      JSON.stringify({ ...kept, [key]: Math.max(digits, USUAL_DIGITS) })
    );
  } catch {
    // Room only: a full storage costs nothing but the few pixels.
  }
};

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
  // As the last opening of the program left them; the room does not change while it is open.
  const [digits] = useState(readDigits);
  const isKnown = !state.isLoading && !state.isFailed;
  useEffect(() => {
    if (!isKnown) return;
    for (const { id, count } of items)
      if (typeof count === "number" && counts.get(keyOf(id)) !== count) {
        counts.set(keyOf(id), count);
        keepDigits(keyOf(id), count);
      }
  });
  return items.map((tab) => {
    if (tab.count === undefined) return tab;
    const room = digits[keyOf(tab.id)];
    const item = room === undefined ? tab : { countDigits: room, ...tab };
    if (state.isFailed) return { ...item, count: null };
    if (isKnown && item.count !== null) return item;
    return { ...item, count: counts.get(keyOf(item.id)) ?? null };
  });
};

export type { TabCounts };
export { TabCountsContext, useTabCounts };
