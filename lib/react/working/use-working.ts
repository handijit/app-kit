import { messageOf } from "@handijitcom/app-kit";
import { toast } from "@handijitcom/ui";
import { useCallback, useRef, useState } from "react";

/** What a press does; one that goes on after it returns answers its promise. */
type Work = () => void | Promise<unknown>;

type Working = {
  /** Whether the work of this key is on its way: its button says so (`isLoading`). */
  isWorking: (key: string) => boolean;
  /** Does it, unless the last press of the same key is still on its way. */
  start: (key: string, work: Work) => void | Promise<void>;
};

/**
 * The buttons that do their work by the press alone, with no window in between: from the press to
 * the answer the button is at work and takes no second press; a rejection is said in a notice and
 * the button opens again. Work that returns nothing is as if this were not here.
 */
const useWorking = (): Working => {
  const running = useRef(new Set<string>());
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const start = useCallback((key: string, work: Work): void | Promise<void> => {
    if (running.current.has(key)) return undefined;
    const answer = work();
    if (!(answer instanceof Promise)) return undefined;
    running.current.add(key);
    setShown(new Set(running.current));
    return (answer as Promise<void>)
      .catch((cause: unknown) => {
        toast.error(messageOf(cause));
      })
      .finally(() => {
        running.current.delete(key);
        setShown(new Set(running.current));
      });
  }, []);
  return { isWorking: (key) => shown.has(key), start };
};

export type { Work };
export { useWorking };
