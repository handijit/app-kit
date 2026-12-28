import type { InFlight } from "@handijitcom/app-kit";

type LeaveQuestionOptions = {
  /**
   * Asks "Yazdıklarınız kaydedilmedi"; true: close without saving. `page` is the only page
   * asked about; without it the whole program closes.
   */
  readonly ask: (page?: number) => Promise<boolean>;
  /**
   * 8.34: the saves under way; the question waits for them, and is not asked when they leave nothing
   * unsaved.
   */
  readonly requests?: Pick<InFlight, "isBusy" | "settled">;
};

/** Whether the program's window may close, asked of the user while its page holds unsaved work. */
type LeaveQuestion = {
  /** A page's word (`program:unsaved`): whether a screen of it holds unsaved changes. */
  readonly report: (isUnsaved: boolean, page: number) => void;
  /**
   * Whether the close waits for the user: nothing may be closed then. `goOn` closes again once
   * they chose to leave; staying calls nothing. `page`: only that page's window closes; without
   * it every window does.
   */
  readonly isHeld: (goOn: () => void, page?: number) => boolean;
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
const createLeaveQuestion = ({
  ask,
  requests,
}: LeaveQuestionOptions): LeaveQuestion => {
  /** The pages that hold unsaved work, by their ids. */
  const unsaved = new Set<number>();
  let isReleased = false;
  /** What goes on after the question on screen; the last asked, so a quit wins over a close. */
  let next: (() => void) | null = null;

  const holds = (page: number | undefined): boolean =>
    page === undefined ? unsaved.size > 0 : unsaved.has(page);
  const leaves = async (page: number | undefined): Promise<boolean> => {
    if (requests?.isBusy() === true) {
      await requests.settled();
      if (!holds(page)) return true;
    }
    return ask(page);
  };

  return {
    report: (isUnsaved, page) => {
      if (!isUnsaved) {
        unsaved.delete(page);
        return;
      }
      unsaved.add(page);
      // Work begun after a shutdown somebody called off is asked about again.
      isReleased = false;
    },
    isHeld: (goOn, page) => {
      if (!holds(page) || isReleased) return false;
      const isAsking = next !== null;
      next = goOn;
      if (!isAsking)
        void leaves(page)
          // A question that cannot be shown never locks the program.
          .catch(() => true)
          .then((isLeaving) => {
            const go = next as () => void;
            next = null;
            if (!isLeaving) return;
            // A quit asked for behind one window's question asks about the others itself.
            if (page === undefined) unsaved.clear();
            else unsaved.delete(page);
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
