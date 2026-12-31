/** The space between an amount and its currency: "5.820,00 TL", "50,00 USD"; not a plate's "34 ABC". */
const BEFORE_CURRENCY = /(?<=\d,\d+) (?=[A-Z]{2,3}(?![\p{L}\d]))/gu;

const NO_BREAK_SPACE = "\u00a0";

/**
 * A line of text as it is drawn: no line ends between an amount and its currency. For the screen only;
 * `formatMoney` keeps its plain space, which exports, papers and searches compare with.
 */
export const withWholeAmounts = (text: string): string =>
  text.replace(BEFORE_CURRENCY, NO_BREAK_SPACE);
