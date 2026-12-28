import { messageOf, pageRequests } from "@handijitcom/app-kit";
import { toast } from "@handijitcom/ui";
import {
  useCallback,
  useInsertionEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";

import { useOpenTab } from "../navigation/open-tab-context";
import type { OpenTabScope } from "../navigation/open-tab-context";

/**
 * Whether any screen holds changes not saved yet (every leave guard reports here), and the one
 * question asked before something drops them without a move between screens: a change of user,
 * signing out, another user signing in at a lock, closing the window. A move between screens
 * is asked by the screen's own leave guard.
 */
type Work = {
  readonly save: SaveWork | null;
  /** The open tab it stands in, which may be behind another. */
  readonly tab: Pick<OpenTabScope, "id" | "show"> | null;
};
const works = new Set<Work>();

/**
 * A screen's own save, as its "Kaydet" does it: true once everything is written; false when the
 * screen kept it, having said why and taken the focus to the field.
 */
type SaveWork = () => boolean | Promise<boolean>;

/** Whether a screen on view holds unsaved changes. */
const hasUnsavedWork = (): boolean => works.size > 0;

/**
 * Goes on with a move that would drop unsaved work: at once, or after the save under way (the last line
 * of a list, left by the very press that asks). `go` looks again and asks when something is unsaved still.
 */
const afterSaves = (isUnsaved: boolean, go: () => void): void => {
  if (isUnsaved && pageRequests.isBusy()) void pageRequests.settled().then(go);
  else go();
};

/** The unsaved work of one tab; null: all of it. */
const worksOf = (tab: number | null): readonly Work[] =>
  [...works].filter((work) => tab === null || work.tab?.id === tab);

/** Whether a tab holds unsaved changes, on view or not; without tabs, whether the screen does. */
const hasUnsavedWorkIn = (tab: number | null): boolean =>
  worksOf(tab).length > 0;

/**
 * Whether everything unsaved can be saved from the question on screen (a tab's asks about that tab
 * alone): every screen gave its save.
 */
const canSaveUnsavedWork = (
  tab: number | null = question?.tab ?? null
): boolean => {
  const asked = worksOf(tab);
  return asked.length > 0 && asked.every(({ save }) => save !== null);
};

/** Saves one after another; false at the first one kept. A save that throws is said in a notice. */
const saveAll = async (
  saves: readonly (SaveWork | null)[]
): Promise<boolean> => {
  try {
    for (const save of saves) if ((await save?.()) !== true) return false;
    return true;
  } catch (cause) {
    toast.error(messageOf(cause));
    return false;
  }
};

/** Saves everything unsaved on view by the screens' own saves. */
const saveUnsavedWork = (tab: number | null = null): Promise<boolean> =>
  saveAll(
    worksOf(tab).map(
      ({ save, tab: its }) =>
        save &&
        (() => {
          // On view first: a refused save leads to its field.
          if (its !== null) flushSync(its.show);
          return save();
        })
    )
  );

/**
 * Counts a screen's unsaved changes while `isDirty` (`useLeaveGuard` calls it). Alone it asks only at
 * the window's close: the menu and Back drop the changes. A screen that is typed into draws
 * `LeaveQuestion` instead, which counts them too. With `save` the question offers "Kaydet ve çık".
 */
const useUnsavedWork = (isDirty: boolean, save?: SaveWork): void => {
  const latest = useRef(save);
  const scope = useOpenTab();
  const tab = scope?.id;
  const show = scope?.show;
  // Insertion effects, for they stay while a tab is behind another; every other effect ends then.
  useInsertionEffect(() => {
    latest.current = save;
  });
  const canSave = save !== undefined;
  useInsertionEffect(() => {
    if (!isDirty) return undefined;
    const work: Work = {
      save: canSave ? () => (latest.current as SaveWork)() : null,
      tab: tab === undefined || show === undefined ? null : { id: tab, show },
    };
    works.add(work);
    // Nothing may be drawn from an insertion effect itself.
    queueMicrotask(emit);
    return () => {
      works.delete(work);
      queueMicrotask(emit);
    };
  }, [isDirty, canSave, tab, show]);
};

/** The question on screen: what each answer does. */
type LossQuestion = {
  proceed: () => void;
  stay: () => void;
  /** Everything was saved: nothing is lost, so nothing was agreed to. */
  saved: () => void;
  /** The one tab it is about. */
  tab?: number;
  /** That tab is to be closed; else another screen is to be drawn in it. */
  isClosing?: boolean;
};

let question: LossQuestion | null = null;
/** The user already agreed to drop the work (a change of user): the sign-in does not ask again. */
let isLossAccepted = false;
const listeners = new Set<() => void>();
const emit = (): void => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Runs `action`, or asks first while something is unsaved. */
const askOrGo = (action: () => void, stay: () => void): void => {
  if (!hasUnsavedWork() || isLossAccepted) {
    action();
    return;
  }
  question = {
    proceed: () => {
      isLossAccepted = true;
      action();
    },
    stay,
    saved: action,
  };
  // What was typed last is what the user is asked about: its tab comes on view.
  [...works].at(-1)?.tab?.show();
  emit();
};

/**
 * Runs `action` at once when nothing is unsaved (or the loss was already agreed to); otherwise
 * asks "Yazdıklarınız kaydedilmedi" first (`UnsavedWorkGuard`) and runs it only on the
 * answer to go on. `stay` runs when the user stays with the work. A save under way is waited for (8.34).
 */
const askBeforeLosingWork = (
  action: () => void,
  stay: () => void = () => undefined
): void => {
  afterSaves(hasUnsavedWork() && !isLossAccepted, () => {
    askOrGo(action, stay);
  });
};

/** Asks about one tab's unsaved changes alone, and runs `action` on the answer to go on. */
const askBeforeLosingTab = (
  tab: number,
  isClosing: boolean,
  action: () => void,
  stay: () => void
): void => {
  question = { proceed: action, stay, saved: action, tab, isClosing };
  emit();
};

/** `hasUnsavedWork` as a component follows it. */
const useHasUnsavedWork = (): boolean =>
  useSyncExternalStore(subscribe, hasUnsavedWork, hasUnsavedWork);

/** Asks, at the time, whether the tab a component stands in (without tabs, the screen) holds unsaved changes. */
const useHasUnsavedWorkHere = (): (() => boolean) => {
  const tab = useOpenTab()?.id ?? null;
  return useCallback(() => hasUnsavedWorkIn(tab), [tab]);
};

/** `canSaveUnsavedWork` as a component follows it, for one tab when `tab` is given. */
const useCanSaveUnsavedWork = (tab?: number): boolean =>
  useSyncExternalStore(
    subscribe,
    () => canSaveUnsavedWork(tab),
    () => canSaveUnsavedWork(tab)
  );

const askedNow = (): LossQuestion | null => question;

/** The question on screen, if any. */
const useLossQuestion = (): LossQuestion | null =>
  useSyncExternalStore(subscribe, askedNow, askedNow);

/** The user's answer. */
const answerLossQuestion = (proceed: boolean): void => {
  const asked = question;
  question = null;
  emit();
  if (asked === null) return;
  if (proceed) asked.proceed();
  else asked.stay();
};

/** The answer "Kaydet ve çık": goes on once everything is saved; else the user stays with it. */
const saveAtLossQuestion = async (): Promise<void> => {
  const asked = question;
  question = null;
  // Closed first: the field a refused save goes to takes the focus.
  flushSync(emit);
  if (asked === null) return;
  if (await saveUnsavedWork(asked.tab)) asked.saved();
  else asked.stay();
};

/** A session began (someone signed in): the next loss is asked about again. */
const resetLossAcceptance = (): void => {
  isLossAccepted = false;
};

/**
 * A sign-in at a lock: another user than the locked one starts their own workspace and the
 * locked user's unsaved changes would go, so that is asked first. Null: the user stayed.
 */
const signInKeepingWork = <R extends { ok: boolean }>(
  lockedUserCode: string | null,
  code: string,
  signIn: () => Promise<R>
): Promise<R | null> => {
  const signedIn: Promise<R | null> =
    lockedUserCode === null || lockedUserCode === code
      ? signIn()
      : new Promise<R | null>((resolve) => {
          askBeforeLosingWork(
            () => {
              resolve(signIn());
            },
            () => {
              resolve(null);
            }
          );
        });
  return signedIn.then((result) => {
    if (result?.ok === true) resetLossAcceptance();
    return result;
  });
};

export type { LossQuestion, SaveWork };
export {
  afterSaves,
  answerLossQuestion,
  askBeforeLosingTab,
  askBeforeLosingWork,
  hasUnsavedWork,
  hasUnsavedWorkIn,
  resetLossAcceptance,
  saveAll,
  saveAtLossQuestion,
  saveUnsavedWork,
  signInKeepingWork,
  useCanSaveUnsavedWork,
  useHasUnsavedWork,
  useHasUnsavedWorkHere,
  useLossQuestion,
  useUnsavedWork,
};
