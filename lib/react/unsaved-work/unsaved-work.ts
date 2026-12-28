import { messageOf } from "@handijitcom/app-kit";
import { toast } from "@handijitcom/ui";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

/**
 * Whether any screen holds changes not saved yet (every leave guard reports here), and the one
 * question asked before something drops them without a move between screens: a change of user,
 * signing out, another user signing in at a lock, closing the window. A move between screens
 * is asked by the screen's own leave guard.
 */
const works = new Set<{ readonly save: SaveWork | null }>();

/**
 * A screen's own save, as its "Kaydet" does it: true once everything is written; false when the
 * screen kept it, having said why and taken the focus to the field.
 */
type SaveWork = () => boolean | Promise<boolean>;

/** Whether a screen on view holds unsaved changes. */
const hasUnsavedWork = (): boolean => works.size > 0;

/** Whether everything unsaved can be saved from the question: every screen gave its save. */
const canSaveUnsavedWork = (): boolean =>
  works.size > 0 && [...works].every(({ save }) => save !== null);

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
const saveUnsavedWork = (): Promise<boolean> =>
  saveAll([...works].map(({ save }) => save));

/**
 * Counts a screen's unsaved changes while `isDirty` (`useLeaveGuard` calls it). Alone it asks only at
 * the window's close: the menu and Back drop the changes. A screen that is typed into draws
 * `LeaveQuestion` instead, which counts them too. With `save` the question offers "Kaydet ve çık".
 */
const useUnsavedWork = (isDirty: boolean, save?: SaveWork): void => {
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  const canSave = save !== undefined;
  useEffect(() => {
    if (!isDirty) return undefined;
    const work = {
      save: canSave ? () => (latest.current as SaveWork)() : null,
    };
    works.add(work);
    emit();
    return () => {
      works.delete(work);
      emit();
    };
  }, [isDirty, canSave]);
};

/** The question on screen: what each answer does. */
type LossQuestion = {
  proceed: () => void;
  stay: () => void;
  /** Everything was saved: nothing is lost, so nothing was agreed to. */
  saved: () => void;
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

/**
 * Runs `action` at once when nothing is unsaved (or the loss was already agreed to); otherwise
 * asks "Yazdıklarınız kaydedilmedi" first (`UnsavedWorkGuard`) and runs it only on the
 * answer to go on. `stay` runs when the user stays with the work.
 */
const askBeforeLosingWork = (
  action: () => void,
  stay: () => void = () => undefined
): void => {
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
  emit();
};

/** `hasUnsavedWork` as a component follows it. */
const useHasUnsavedWork = (): boolean =>
  useSyncExternalStore(subscribe, hasUnsavedWork, hasUnsavedWork);

/** `canSaveUnsavedWork` as a component follows it. */
const useCanSaveUnsavedWork = (): boolean =>
  useSyncExternalStore(subscribe, canSaveUnsavedWork, canSaveUnsavedWork);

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
  if (await saveUnsavedWork()) asked.saved();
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
  answerLossQuestion,
  askBeforeLosingWork,
  hasUnsavedWork,
  resetLossAcceptance,
  saveAll,
  saveAtLossQuestion,
  saveUnsavedWork,
  signInKeepingWork,
  useCanSaveUnsavedWork,
  useHasUnsavedWork,
  useLossQuestion,
  useUnsavedWork,
};
