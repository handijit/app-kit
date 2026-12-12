const FIXED_TRACK = /^\s*(\d+(?:\.\d+)?)px\s*$/;
const MINMAX_TRACK = /^\s*minmax\(\s*(\d+(?:\.\d+)?)px/;

/** The narrowest a grid track may be, in px: `120px` → 120, `minmax(160px, 2fr)` → 160, `1fr` → 0. */
const trackMinWidth = (track: string): number => {
  const fixed = FIXED_TRACK.exec(track);
  if (fixed !== null) return Number(fixed[1]);
  const range = MINMAX_TRACK.exec(track);
  if (range !== null) return Number(range[1]);
  return 0;
};

/**
 * The columns that fit a table `available` px wide: while their narrowest widths add up to
 * more, the column with the lowest `drop` rank goes first (`drop` 1 before 2); a column without
 * a rank always stays. Nothing is dropped before the table has been measured (`available` 0).
 * `reserved` is width taken by something else in the row (the selection column).
 */
const fitColumns = <Column extends { width: string; drop?: number }>(
  columns: readonly Column[],
  available: number,
  reserved = 0
): Column[] => {
  const kept = [...columns];
  if (!(available > 0)) return kept;
  let total = kept.reduce(
    (sum, column) => sum + trackMinWidth(column.width),
    reserved
  );
  const order = columns
    .filter((column) => column.drop !== undefined)
    .sort((a, b) => (a.drop as number) - (b.drop as number));
  for (const column of order) {
    if (total <= available) break;
    kept.splice(kept.indexOf(column), 1);
    total -= trackMinWidth(column.width);
  }
  return kept;
};

export { fitColumns, trackMinWidth };
