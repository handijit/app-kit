const FIXED_TRACK = /^\s*(\d+(?:\.\d+)?)(px|rem)\s*$/;
const MINMAX_TRACK = /^\s*minmax\(\s*(\d+(?:\.\d+)?)(px|rem)\s*,/;
const MINMAX_PARTS = /^\s*minmax\(\s*([^,]+?)\s*,\s*(.+?)\s*\)\s*$/;

/** The CSS root font size a `rem` is when the page has not been measured. */
const ROOT_FONT_SIZE = 16;

const toPx = (value: string, unit: string, rootFontSize: number): number =>
  unit === "rem" ? Number(value) * rootFontSize : Number(value);

/**
 * The narrowest a grid track may be, in px: `120px` → 120, `minmax(160px, 2fr)` → 160,
 * `minmax(8rem, 1fr)` → 128 (at a 16px root), `1fr` → 0. `rootFontSize` is the px of a `rem`.
 */
const trackMinWidth = (
  track: string,
  rootFontSize: number = ROOT_FONT_SIZE
): number => {
  const fixed = FIXED_TRACK.exec(track);
  if (fixed !== null)
    return toPx(fixed[1] as string, fixed[2] as string, rootFontSize);
  const range = MINMAX_TRACK.exec(track);
  if (range !== null)
    return toPx(range[1] as string, range[2] as string, rootFontSize);
  return 0;
};

/**
 * A track at least `min` px wide: a fixed track grows to it, a `minmax` track's minimum rises to
 * it, a flexible track (`1fr`, `auto`) gets it as its minimum. A track already that wide is
 * answered as it is.
 */
const widenTrack = (
  track: string,
  min: number,
  rootFontSize: number = ROOT_FONT_SIZE
): string => {
  if (!(min > trackMinWidth(track, rootFontSize))) return track;
  const px = `${String(min)}px`;
  if (FIXED_TRACK.test(track)) return px;
  const parts = MINMAX_PARTS.exec(track);
  if (parts !== null) return `minmax(${px}, ${parts[2] as string})`;
  return `minmax(${px}, ${track.trim()})`;
};

/**
 * The columns that fit a table `available` px wide: while their narrowest widths add up to
 * more, the column with the lowest `drop` rank goes first (`drop` 1 before 2); a column without
 * a rank always stays. Nothing is dropped before the table has been measured (`available` 0).
 * `reserved` is width taken by something else in the row (the selection column);
 * `rootFontSize` is the px of a `rem` track.
 * @deprecated `VirtualTable` draws every column and scrolls sideways.
 */
const fitColumns = <Column extends { width: string; drop?: number }>(
  columns: readonly Column[],
  available: number,
  reserved = 0,
  rootFontSize: number = ROOT_FONT_SIZE
): Column[] => {
  const kept = [...columns];
  if (!(available > 0)) return kept;
  let total = kept.reduce(
    (sum, column) => sum + trackMinWidth(column.width, rootFontSize),
    reserved
  );
  const order = columns
    .filter((column) => column.drop !== undefined)
    .sort((a, b) => (a.drop as number) - (b.drop as number));
  for (const column of order) {
    if (total <= available) break;
    kept.splice(kept.indexOf(column), 1);
    total -= trackMinWidth(column.width, rootFontSize);
  }
  return kept;
};

export { fitColumns, trackMinWidth, widenTrack };
