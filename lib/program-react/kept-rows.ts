import { useContext, useEffect, useRef } from "react";

import { CellSavesContext } from "./engine/cell-saves";
import type { CellSave } from "./engine/cell-saves";

type Kept = {
  readonly save: CellSave;
  /** Where it stood, and as what the list drew it. */
  readonly at: number;
  readonly row: object;
};
/** One question's rows on the screen, and those of them a cell was written in. */
type Place = { rows: readonly unknown[]; readonly kept: Map<string, Kept> };

const idOf = (row: unknown): unknown =>
  (row as { readonly id?: unknown } | null)?.id;

type WithKept = <Page extends { readonly rows: readonly unknown[] }>(
  read: () => Promise<Page>
) => Promise<Page & { readonly kept?: number }>;

/**
 * A list's reading with the rows that stay on the screen (8.22): one whose cell was written keeps
 * its place when the answer no longer has it (it fits the filter no more), read again as it is now,
 * until another question is asked. One that is still answered, or is deleted, is not kept.
 */
const useKeptRows = (question: string): WithKept => {
  const saves = useContext(CellSavesContext);
  const place = useRef<Place>({ rows: [], kept: new Map() });
  useEffect(() => {
    place.current = { rows: [], kept: new Map() };
  }, [question]);
  useEffect(
    () =>
      saves.listen((save) => {
        const { kept, rows } = place.current;
        const at = rows.findIndex((row) => idOf(row) === save.id);
        if (at !== -1) kept.set(save.id, { save, at, row: rows[at] as object });
      }),
    [saves]
  );
  return async (read) => {
    const here = place.current;
    // A cell written while this is read belongs to the reading after it.
    const before = [...here.kept];
    const page = await read();
    const ids = new Set(page.rows.map(idOf));
    const looked = await Promise.all(
      before.map(async ([id, kept]) => ({
        id,
        kept,
        now: ids.has(id) ? null : await kept.save.read(),
      }))
    );
    const rows = [...page.rows];
    for (const { id, kept, now } of looked.toSorted(
      (one, other) => one.kept.at - other.kept.at
    ))
      if (now !== null) rows.splice(kept.at, 0, { ...kept.row, ...now });
      else if (here.kept.get(id) === kept) here.kept.delete(id);
    here.rows = rows;
    const count = rows.length - page.rows.length;
    return count === 0 ? page : { ...page, rows, kept: count };
  };
};

export { useKeptRows };
