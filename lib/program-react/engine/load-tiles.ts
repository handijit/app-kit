/** The reads Bugün may need, by name. */
type TileSources = Readonly<Record<string, () => Promise<unknown>>>;

/** What each read gave; null for one that failed or was not needed. */
type TileData<Sources extends TileSources> = {
  readonly [Name in keyof Sources]: Awaited<ReturnType<Sources[Name]>> | null;
};

/**
 * Reads what Bugün's tiles need (7.2), each source once however many tiles share it: one that
 * fails reads as null and its tile is left out, the others stay. When every read fails the first
 * failure is thrown, so the page says it could not be read instead of showing an empty day.
 */
const loadTiles = async <Sources extends TileSources>(
  sources: Sources,
  needed: Iterable<keyof Sources & string> = Object.keys(sources)
): Promise<TileData<Sources>> => {
  const names = [...new Set(needed)];
  const reads = await Promise.allSettled(
    names.map(async (name) => (sources[name] as () => Promise<unknown>)())
  );
  const failures = reads.filter((read) => read.status === "rejected");
  if (failures.length > 0 && failures.length === reads.length)
    throw (failures[0] as PromiseRejectedResult).reason;
  const values = new Map(
    reads.map((read, index) => [
      names[index],
      read.status === "fulfilled" ? read.value : null,
    ])
  );
  return Object.fromEntries(
    Object.keys(sources).map((name) => [name, values.get(name) ?? null])
  ) as TileData<Sources>;
};

export type { TileData, TileSources };
export { loadTiles };
