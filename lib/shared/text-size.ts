/** The sizes of everything on the screen (ORTAK section 15), smallest first. */
const TEXT_SIZES = Object.freeze([
  "small",
  "normal",
  "large",
  "extra-large",
] as const);

/** One of `TEXT_SIZES`. */
type TextSize = (typeof TEXT_SIZES)[number];

export type { TextSize };
export { TEXT_SIZES };
