import { useEffect, useSyncExternalStore } from "react";

/**
 * Whether any screen holds changes not saved yet (every leave guard reports here), and the one
 * question asked before something drops them without a move between screens: a change of user,
 * signing out, another user signing in at a lock, closing the window. A move between screens
 * is asked by the screen's own leave guard.
 */
let dirtyScreens = 0;

/** Whether a screen on view holds unsaved changes. */
const hasUnsavedWork = (): boolean => dirtyScreens > 0;

/**
 * Counts a screen's unsaved changes while `isDirty` (`useLeaveGuard` calls it). Alone it asks only at
 * the window's close: the menu and Back drop the changes. A screen that is typed into draws
 * `LeaveQuestion` instead, which counts them too.
 */
const useUnsavedWork = (isDirty: boolean): void => {
  useEffect(() => {
    if (!isDirty) return undefined;
    dirtyScreens += 1;
    emit();
    return () => {
      dirtyScreens -= 1;
      emit();
    };
  }, [isDirty]);
};

/** The question on screen: what each answer does. */
type LossQuestion = { proceed: () => void; stay: () => void };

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
 * asks "Kaydedilmemiş değişiklikler var" first (`UnsavedWorkGuard`) and runs it only on the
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
  };
  emit();
};

/** `hasUnsavedWork` as a component follows it. */
const useHasUnsavedWork = (): boolean =>
  useSyncExternalStore(subscribe, hasUnsavedWork);

/** The question on screen, if any. */
const useLossQuestion = (): LossQuestion | null =>
  useSyncExternalStore(subscribe, () => question);

/** The user's answer. */
const answerLossQuestion = (proceed: boolean): void => {
  const asked = question;
  question = null;
  emit();
  if (asked === null) return;
  if (proceed) asked.proceed();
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

export type { LossQuestion };
export {
  answerLossQuestion,
  askBeforeLosingWork,
  hasUnsavedWork,
  resetLossAcceptance,
  signInKeepingWork,
  useHasUnsavedWork,
  useLossQuestion,
  useUnsavedWork,
};
