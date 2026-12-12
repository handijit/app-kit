/** Where drafts are kept: the window's `localStorage`, or anything shaped like it. */
type DraftStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  /** The keys it holds, for `keys` and `prune`; without it they find nothing. */
  readonly length?: number;
  key?: (index: number) => string | null;
};

/** A kept draft: the form's value and when it was kept (epoch ms). */
type SavedDraft<T> = { value: T; savedAt: number };

type DraftStoreOptions = {
  /**
   * Where the drafts are kept. Default the window's `localStorage` (in Electron it lives in the
   * program's `userData`, beside its data file, and survives a restart); where there is none, or
   * it cannot be read (a sandboxed preview), a store in memory that lasts as long as the window.
   */
  storage?: DraftStorage;
  /** What every key starts with. Default "hd-draft:". */
  prefix?: string;
  /** The clock (epoch ms). */
  now?: () => number;
  /** A draft older than this is dropped instead of offered. Default 30 days. */
  maxAgeMs?: number;
};

/** The drafts of half-filled forms, by a key the screen chooses ("cari:new", "cari:edit:42"). */
type DraftStore = {
  /** The draft kept under `key`, or null: none, unreadable or too old (which is dropped). */
  load: <T>(key: string) => SavedDraft<T> | null;
  /** Keeps `value` under `key`; answers false when it could not be kept (the storage is full). */
  save: (key: string, value: unknown) => boolean;
  /** Drops the draft of `key` (the form was saved, or the person threw the draft away). */
  discard: (key: string) => void;
  /** The keys that hold a draft, without the prefix. */
  keys: () => string[];
  /** Drops the drafts older than `maxAgeMs`; answers how many. */
  prune: () => number;
};

const DEFAULT_MAX_AGE_MS = 30 * 24 * 60 * 60_000;
const BIGINT_TAG = "$hd:bigint";

/** A storage in memory: what a window without `localStorage` keeps its drafts in. */
const memoryStorage = (): DraftStorage => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
  };
};

const defaultStorage = (): DraftStorage => {
  try {
    const storage = (globalThis as { localStorage?: DraftStorage })
      .localStorage;
    if (storage !== undefined) {
      // Reading may throw in a sandboxed window; a store that cannot be read is no store.
      storage.getItem("hd-draft:probe");
      return storage;
    }
  } catch {
    // Falls through to memory.
  }
  return memoryStorage();
};

/**
 * A form's value as text. The data contract's amounts are `bigint`s, which JSON cannot carry: each
 * is written as `{"$hd:bigint": "1250"}` and read back as the same `bigint`.
 */
const encodeDraft = (draft: SavedDraft<unknown>): string =>
  JSON.stringify(draft, (_key, value: unknown) =>
    typeof value === "bigint" ? { [BIGINT_TAG]: value.toString() } : value
  );

const decodeDraft = (text: string): SavedDraft<unknown> | null => {
  const parsed: unknown = JSON.parse(text, (_key, value: unknown) =>
    typeof value === "object" &&
    value !== null &&
    Object.keys(value).length === 1 &&
    typeof (value as Record<string, unknown>)[BIGINT_TAG] === "string"
      ? BigInt((value as Record<string, string>)[BIGINT_TAG] as string)
      : value
  );
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("value" in parsed) ||
    typeof (parsed as { savedAt?: unknown }).savedAt !== "number"
  )
    return null;
  return parsed as SavedDraft<unknown>;
};

/**
 * Draft protection (PLAN §6.7, "yarım form kapanınca kaybolmaz"): a half-filled form's value is
 * kept under a key while the person types, so a form that is closed (by mistake, by a crash, by a
 * quit) offers it back the next time it opens (`useDraft`, `DraftNotice` in `/react`). Every read
 * and write is guarded: a full, missing or unreadable storage costs the draft, never the form.
 */
const createDraftStore = ({
  storage = defaultStorage(),
  prefix = "hd-draft:",
  now = () => Date.now(),
  maxAgeMs = DEFAULT_MAX_AGE_MS,
}: DraftStoreOptions = {}): DraftStore => {
  const discard = (key: string): void => {
    try {
      storage.removeItem(prefix + key);
    } catch {
      // Nothing to drop where nothing can be read.
    }
  };

  const read = (key: string): SavedDraft<unknown> | null => {
    let draft: SavedDraft<unknown> | null;
    try {
      const text = storage.getItem(prefix + key);
      if (text === null) return null;
      draft = decodeDraft(text);
    } catch {
      draft = null;
    }
    if (draft === null || now() - draft.savedAt > maxAgeMs) {
      discard(key);
      return null;
    }
    return draft;
  };

  const keys = (): string[] => {
    const found: string[] = [];
    try {
      const count = storage.length ?? 0;
      for (let index = 0; index < count; index += 1) {
        const key = storage.key?.(index) ?? null;
        if (key?.startsWith(prefix) === true)
          found.push(key.slice(prefix.length));
      }
    } catch {
      // A storage that cannot be listed holds nothing we can find.
    }
    return found;
  };

  return {
    load: <T>(key: string) => read(key) as SavedDraft<T> | null,
    save: (key, value) => {
      try {
        storage.setItem(prefix + key, encodeDraft({ value, savedAt: now() }));
        return true;
      } catch {
        return false;
      }
    },
    discard,
    keys,
    prune: () => {
      let dropped = 0;
      for (const key of keys()) if (read(key) === null) dropped += 1;
      return dropped;
    },
  };
};

export type { DraftStorage, DraftStore, DraftStoreOptions, SavedDraft };
export { createDraftStore, memoryStorage };
