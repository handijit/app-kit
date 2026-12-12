type DataBusOptions = {
  /** The area a channel reads (default: the part before the first colon, `products:list` → `products`). */
  areaOf?: (channel: string) => string;
  /** Further areas a channel's answer depends on, by its area: `{ stock: ["products"] }`. */
  depends?: Readonly<Record<string, readonly string[]>>;
};

/** Who reads what, and who must read again after a write. */
type DataBus = {
  /** Every subscription of a matching area reads again. */
  invalidate: (...areas: string[]) => void;
  /** Every subscription reads again (a restore, a reset, a list's "try again"). */
  reloadAll: () => void;
  /** Calls `listener` whenever `channel`'s answer may have changed; returns the unsubscribe. */
  subscribe: (channel: string, listener: () => void) => () => void;
  /** The areas a channel's answer depends on: its own and those of `depends`. */
  watchedAreas: (channel: string) => ReadonlySet<string>;
  /** The area of a channel. */
  areaOf: (channel: string) => string;
};

const defaultAreaOf = (channel: string): string =>
  channel.split(":")[0] as string;

/**
 * Screens refresh after a write without knowing who reads what: a write names the areas it
 * touched ("products", "stock"), and every subscription whose channel depends on one of them
 * is told. A change under the program (a restore) tells everyone.
 */
const createDataBus = ({
  areaOf = defaultAreaOf,
  depends = {},
}: DataBusOptions = {}): DataBus => {
  const listeners = new Map<() => void, ReadonlySet<string>>();
  const watchedAreas = (channel: string): ReadonlySet<string> => {
    const own = areaOf(channel);
    return new Set([
      own,
      ...(Object.hasOwn(depends, own)
        ? (depends[own] as readonly string[])
        : []),
    ]);
  };
  // A copy: a listener may unsubscribe itself or another while being told.
  const tell = (matches: (watched: ReadonlySet<string>) => boolean): void => {
    for (const [listener, watched] of [...listeners]) {
      if (listeners.has(listener) && matches(watched)) listener();
    }
  };
  return {
    invalidate: (...areas) =>
      tell((watched) => areas.some((area) => watched.has(area))),
    reloadAll: () => tell(() => true),
    subscribe: (channel, listener) => {
      // A wrapper per subscription: the same function subscribed twice is two subscriptions.
      const own = (): void => listener();
      listeners.set(own, watchedAreas(channel));
      return () => {
        listeners.delete(own);
      };
    },
    watchedAreas,
    areaOf,
  };
};

export type { DataBus, DataBusOptions };
export { createDataBus };
