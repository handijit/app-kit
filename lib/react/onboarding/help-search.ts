import { foldTurkish } from "@handijitcom/tr";
import type { ReactNode } from "react";

/** A help article: offline, written with the program (TASARIM §11). */
type HelpArticle<Route = unknown> = {
  id: string;
  title: string;
  /** One sentence under the title in the list. */
  summary: string;
  /** The article: steps, a screenshot. */
  body: ReactNode;
  /** Words a person may search with ("fatura", "e-fatura", "kesmek"). */
  keywords?: readonly string[];
  /** The screens this topic explains: the open screen's topics come first. */
  screens?: readonly string[];
  /** The screen to open from the article ("Bu ekrana git"). */
  route?: Route;
};

const fold = (text: string): string => foldTurkish(text).toLowerCase();

/**
 * The topics for a query and a screen: every word of the query must appear in the title, the
 * keywords or the summary (Turkish letters folded); a title hit ranks over a keyword hit over a
 * summary hit. With no query the open screen's topics come first, then the rest in order.
 */
const searchHelp = <Route>(
  topics: readonly HelpArticle<Route>[],
  query: string,
  screen?: string
): HelpArticle<Route>[] => {
  const words = fold(query)
    .split(/\s+/)
    .filter((word) => word !== "");
  const isHere = (topic: HelpArticle<Route>): boolean =>
    screen !== undefined && (topic.screens ?? []).includes(screen);
  if (words.length === 0)
    return [
      ...topics.filter(isHere),
      ...topics.filter((topic) => !isHere(topic)),
    ];
  const scored = topics.map((topic, index) => {
    const title = fold(topic.title);
    const keywords = fold((topic.keywords ?? []).join(" "));
    const summary = fold(topic.summary);
    let score = 0;
    for (const word of words) {
      if (title.includes(word)) score += 4;
      else if (keywords.includes(word)) score += 2;
      else if (summary.includes(word)) score += 1;
      else return { topic, index, score: -1 };
    }
    return { topic, index, score: score + (isHere(topic) ? 1 : 0) };
  });
  return scored
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.topic);
};

export type { HelpArticle };
export { searchHelp };
