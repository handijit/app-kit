type LeaveQuestionOptions = {
  /** Asks "Kaydedilmemiş değişiklikler var"; true: close without saving. */
  readonly ask: () => Promise<boolean>;
};

/** Whether the program's window may close, asked of the user while its page holds unsaved work. */
type LeaveQuestion = {
  /** The page's word (`program:unsaved`): whether a screen holds unsaved changes. */
  readonly report: (isUnsaved: boolean) => void;
  /**
   * Whether the close waits for the user: nothing may be closed then. `goOn` closes again once
   * they chose to leave; staying calls nothing.
   */
  readonly isHeld: (goOn: () => void) => boolean;
  /**
   * The program closes without a question from here on: its own quit past the question, an update
   * being installed, the computer shutting down.
   */
  readonly release: () => void;
};

/**
 * The question before the window's close or the program's quit drops unsaved work (8.1). It comes
 * before the backup at close and the data process's stop, so a user who stays has a whole program.
 */
const createLeaveQuestion = ({ ask }: LeaveQuestionOptions): LeaveQuestion => {
  let isUnsaved = false;
  let isReleased = false;
  /** What goes on after the question on screen; the last asked, so a quit wins over a close. */
  let next: (() => void) | null = null;

  return {
    report: (value) => {
      isUnsaved = value;
      // Work begun after a shutdown somebody called off is asked about again.
      if (value) isReleased = false;
    },
    isHeld: (goOn) => {
      if (!isUnsaved || isReleased) return false;
      const isAsking = next !== null;
      next = goOn;
      if (!isAsking)
        void ask()
          // A question that cannot be shown never locks the program.
          .catch(() => true)
          .then((leaves) => {
            const go = next as () => void;
            next = null;
            if (!leaves) return;
            isUnsaved = false;
            go();
          });
      return true;
    },
    release: () => {
      isReleased = true;
    },
  };
};

export type { LeaveQuestion };
export { createLeaveQuestion };
