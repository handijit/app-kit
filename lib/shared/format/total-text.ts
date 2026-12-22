/** A list's count as a page answers it: engine-kit's `RecordPage`. */
type CountedTotal = {
  readonly total: number;
  /** The count stopped at `total`: there are more. */
  readonly isTotalCapped?: boolean | undefined;
};

/** A list's count as the user reads it (8.5): "1.204", or "10.000+" where the count stopped. */
const totalText = (
  { total, isTotalCapped }: CountedTotal,
  locale = "tr-TR"
): string =>
  `${total.toLocaleString(locale)}${isTotalCapped === true ? "+" : ""}`;

export type { CountedTotal };
export default totalText;
