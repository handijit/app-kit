import { ProgramRefusalError } from "@handijitcom/app-kit";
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
  readonly data: T | null;
  readonly error: string | null;
};

/** The sentence a screen shows for a fault that is no refusal (TASARIM section 3: no raw text). */
const LOAD_FAILED = "Bilgiler okunamadı. Yeniden deneyin.";

/**
 * Loads a screen's data: the value, the sentence the user reads (a refusal's own, else a general
 * one, never a technical text) and a way to try again. `keys` name what the load reads; a change
 * loads again and the last value stays on screen meanwhile. A restore of a backup loads again
 * too, as does an import taken back.
 */
const useLoad = <T>(
  load: () => Promise<T>,
  keys: readonly unknown[]
): Load<T> => {
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const { round: restores } = useContext(RestoreContext);
  const key = JSON.stringify([...keys, round, restores]);
  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => {
        if (isCurrent) setResult({ key, data, error: null });
      },
      (error: unknown) => {
        if (isCurrent)
          setResult({
            key,
            data: null,
            error:
              error instanceof ProgramRefusalError
                ? error.message
                : LOAD_FAILED,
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
