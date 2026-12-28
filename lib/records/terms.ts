import { localizeTexts } from "@handijitcom/engine-kit";
import { toLowerTr } from "@handijitcom/tr";

import type { RecordDefinition, TextRef } from "./definition";

/**
 * A term's text: the program's sector term for a key (`product`, `product.acc`), or undefined
 * when it has none. Usually the engine's `useTerm` lookup over the sector's terms.
 */
type TermLookup = (key: string) => string | undefined;

/** The forms of a record's name the screen writes. */
type RecordTerms = {
  /** "Ürün". */
  one: string;
  /** "ürün": inside a sentence ("Yeni ürün"). */
  oneLower: string;
  /** "Ürünler". */
  many: string;
  /** "ürünü", the accusative ("İlk ürünü ekleyin"); "kaydı" when the program gives none. */
  acc: string;
  /**
   * A label, a help line or an option: its term, or Turkish as written with each
   * `{term:lesson}` and `{lower:lesson}` in it as the sector says it.
   */
  label: (text: TextRef) => string;
};

/**
 * The record's names from its terms. A term key the program has no text for is shown as the key
 * itself ("product"), so a missing term is seen, never silently replaced.
 */
const recordTerms = (
  definition: Pick<RecordDefinition, "terms">,
  term: TermLookup = () => undefined
): RecordTerms => {
  const label = (text: TextRef): string =>
    typeof text === "string"
      ? localizeTexts(text, (key) => term(key) ?? key)
      : (term(text.term) ?? text.term);
  const one = term(definition.terms.one) ?? definition.terms.one;
  return {
    one,
    oneLower: toLowerTr(one),
    many: term(definition.terms.many) ?? definition.terms.many,
    acc: term(`${definition.terms.one}.acc`) ?? "kaydı",
    label,
  };
};

export type { RecordTerms, TermLookup };
export { recordTerms };
