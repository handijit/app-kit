import { ProgramRefusalError, sameRoute } from "@handijitcom/app-kit";
import { useHasUnsavedWorkHere } from "@handijitcom/app-kit/react";
import { toast } from "@handijitcom/ui";
import { useContext, useEffect, useState } from "react";

import { RestoreContext } from "./program-context";

/** A screen's data as `useLoad` gives it. */
type Load<T> = {
  readonly data: T | null;
  readonly error: string | null;
  readonly isLoading: boolean;
  readonly reload: () => void;
};

type Result<T> = {
  readonly key: string;
  /** What it was asked for (`keys`), whichever time. */
  readonly asked: string;
  readonly data: T | null;
  readonly error: string | null;
};

/** The sentence a screen shows for a fault that is no refusal (TASARIM section 3: no raw text). */
const LOAD_FAILED = "Bilgiler okunamadı. Yeniden deneyin.";

/** A record that was on screen and is there no more: deleted in another tab or window. */
const RECORD_GONE = "Bu kayıt silinmiş.";

const failureText = (error: unknown, wasRead: boolean): string => {
  if (!(error instanceof ProgramRefusalError)) return LOAD_FAILED;
  return wasRead && error.code === "NOT_FOUND" ? RECORD_GONE : error.message;
};

/**
 * Loads a screen's data: the value, the sentence the user reads (a refusal's own, else a general
 * one, never a technical text) and a way to try again. `keys` name what the load reads; a change
 * loads again and the last value stays on screen meanwhile. A restore of a backup loads again
 * too, as does an import taken back. A read again that fails while something is typed on the screen is
 * said in a notice and what is typed stays to be read (8.34); so does the value read before while a tab
 * that comes on view reads the same again.
 */
const useLoad = <T>(
  load: () => Promise<T>,
  keys: readonly unknown[]
): Load<T> => {
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const { round: restores } = useContext(RestoreContext);
  const asked = JSON.stringify(keys);
  const key = JSON.stringify([asked, round, restores]);
  const hasTyped = useHasUnsavedWorkHere();
  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => {
        if (!isCurrent) return;
        setResult((last) => ({
          key,
          asked,
          // Read again for a tab that came on view, and nothing changed: the same object, so a form
          // over it keeps what is typed and no table is drawn anew.
          data:
            last?.key === key && sameRoute(last.data, data) ? last.data : data,
          error: null,
        }));
      },
      (error: unknown) => {
        if (!isCurrent) return;
        const kept = result?.asked === asked ? result.data : null;
        const text = failureText(error, kept !== null);
        const isKept = kept !== null && hasTyped();
        if (isKept) toast.error(text);
        setResult({
          key,
          asked,
          data: isKept ? kept : null,
          error: isKept ? null : text,
        });
      }
    );
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `keys` name what the load reads
  }, [key]);
  const isLoading = result?.key !== key;
  return {
    data: result?.data ?? null,
    error: isLoading ? null : (result?.error ?? null),
    isLoading,
    reload: () => setRound((value) => value + 1),
  };
};

export type { Load };
export { LOAD_FAILED, useLoad };
