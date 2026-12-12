import { createDraftStore } from "./draft-store";
import type { DraftStore, SavedDraft } from "./draft-store";
import { useCallback, useEffect, useRef, useState } from "react";

type UseDraftOptions<T> = {
  /**
   * The form's key: what it edits ("cari:new", "cari:edit:42"). Null turns the protection off
   * (while the record loads). A changed key keeps the old form's draft and looks for the new one's.
   */
  key: string | null;
  /** The form's value as it stands; it must be JSON with `bigint`s (the contract's amounts). */
  value: T;
  /** Whether the form differs from what was opened. Only a dirty form is kept. */
  isDirty: boolean;
  /** Where drafts are kept. Default one `createDraftStore()` (the window's `localStorage`) for the window. */
  store?: DraftStore;
  /** How long typing pauses before the value is kept. Default 400 ms. */
  delayMs?: number;
};

type DraftState<T> = {
  /**
   * The draft found when the form opened, until the person restores or discards it (show
   * `DraftNotice`). It stays here while the person types, so it can still be restored.
   */
  draft: SavedDraft<T> | null;
  /** Takes the found draft back: answers its value for the form, and hides the offer. */
  restore: () => T | null;
  /** Throws the found draft away. */
  discard: () => void;
  /**
   * The form was saved (or deliberately emptied): drops the kept draft, and keeps nothing more of
   * the value as it stands now, even if the form closes before `isDirty` turns false.
   */
  clear: () => void;
  /** When the edits were last kept (epoch ms); null when nothing is kept. */
  savedAt: number | null;
};

let windowStore: DraftStore | null = null;
const defaultStore = (): DraftStore => (windowStore ??= createDraftStore());

const NO_VALUE = Symbol("no value");

/**
 * Draft protection for a form (PLAN §6.7): while the form is dirty its value is kept a moment
 * after each change, at once when the form closes (unmounts), and when the window is hidden or
 * quit; the next time the same form opens, `draft` offers it back (`DraftNotice`). A form that
 * stops being dirty (it was saved or reset) drops its draft, as `clear` does. With
 * `UnsavedWorkGuard` the person is asked before leaving and still finds the work if the answer
 * was wrong or the program crashed.
 */
const useDraft = <T>({
  key,
  value,
  isDirty,
  store,
  delayMs = 400,
}: UseDraftOptions<T>): DraftState<T> => {
  const drafts = store ?? defaultStore();
  // The draft found for a key, read when the key is first seen (state adjusted while rendering).
  const [offer, setOffer] = useState(() => ({
    key,
    draft: key === null ? null : drafts.load<T>(key),
  }));
  if (offer.key !== key)
    setOffer({ key, draft: key === null ? null : drafts.load<T>(key) });
  const draft = offer.key === key ? offer.draft : null;
  const [saved, setSaved] = useState<{ key: string; at: number } | null>(null);
  const savedAt =
    isDirty && key !== null && saved?.key === key ? saved.at : null;
  /**
   * The last committed render's options. Updated by the last effect, so the cleanups of a commit
   * that changes the key still read the form that is going away.
   */
  const latest = useRef({ key, value, isDirty, drafts });
  /** The value `clear` was called on: not kept again until it changes. */
  const cleared = useRef<unknown>(NO_VALUE);
  /** Whether this form's edits were kept since it opened: then `discard` leaves them. */
  const kept = useRef(false);
  const previous = useRef({ key, isDirty });

  /** Keeps the latest value now, when there is something to keep. */
  const flush = useCallback((): void => {
    const current = latest.current;
    if (current.key === null || !current.isDirty) return;
    if (Object.is(current.value, cleared.current)) return;
    if (!current.drafts.save(current.key, current.value)) return;
    kept.current = true;
    setSaved({ key: current.key, at: Date.now() });
  }, []);

  // A new form (or a new key) starts with nothing kept and nothing cleared.
  useEffect(() => {
    cleared.current = NO_VALUE;
    kept.current = false;
  }, [key]);

  // Kept a moment after the typing pauses; at once when the key changes or the form closes.
  useEffect(() => {
    if (key === null || !isDirty) return undefined;
    const timer = setTimeout(() => {
      flush();
    }, delayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [key, value, isDirty, delayMs, flush]);

  useEffect(
    () => () => {
      flush();
    },
    [key, flush]
  );

  // A form that is no longer dirty was saved or reset: its draft goes.
  useEffect(() => {
    const before = previous.current;
    previous.current = { key, isDirty };
    if (key === null || before.key !== key || !before.isDirty || isDirty)
      return;
    kept.current = false;
    drafts.discard(key);
  }, [isDirty, key, drafts]);

  // The window hidden or closed (a quit, a crash of the renderer after it): keep it now.
  useEffect(() => {
    const onHide = (): void => {
      flush();
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onHide);
    };
  }, [flush]);

  useEffect(() => {
    latest.current = { key, value, isDirty, drafts };
  });

  const restore = useCallback((): T | null => {
    if (draft === null) return null;
    setOffer({ key, draft: null });
    return draft.value;
  }, [key, draft]);

  const discard = useCallback((): void => {
    setOffer({ key, draft: null });
    // Edits kept since the form opened replaced the found draft; they are not thrown away.
    if (key !== null && !kept.current) drafts.discard(key);
  }, [key, drafts]);

  const clear = useCallback((): void => {
    cleared.current = value;
    kept.current = false;
    setSaved(null);
    if (key !== null) drafts.discard(key);
  }, [key, value, drafts]);

  return { draft, restore, discard, clear, savedAt };
};

export type { DraftState, UseDraftOptions };
export { useDraft };
