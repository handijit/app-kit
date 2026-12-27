import { useAppKit } from "../provider/app-kit-provider";

/** What a form asks of a read: `useLoad`'s answer is one as it is. */
type FormRead = {
  /** Nothing has arrived for what is chosen now; what stands on the screen may be the last one's. */
  readonly isLoading: boolean;
  /** The sentence of a read that failed, or null. */
  readonly error: string | null;
  readonly reload: () => void;
};

type ReadsLock = {
  /** Why nothing may be saved yet; null once every read has arrived. */
  readonly reason: string | null;
  /** What the failed reads say, each sentence once. */
  readonly failures: readonly string[];
  /** Reads the failed ones again. */
  readonly retry: () => void;
};

/**
 * What a form's reads say of its save (8.26): one that failed closes it with its own sentence, one
 * on its way with "Bilgiler okunuyor.".
 */
const useReadsLock = (reads: readonly FormRead[] = []): ReadsLock => {
  const { states } = useAppKit().labels;
  const failed = reads.filter(({ error }) => error !== null);
  const failures = [
    ...new Set(failed.map(({ error }) => error || states.failed)),
  ];
  const isReading = reads.some(({ isLoading }) => isLoading);
  return {
    reason: failures[0] ?? (isReading ? states.reading : null),
    failures,
    retry: () => failed.forEach(({ reload }) => reload()),
  };
};

export type { FormRead, ReadsLock };
export { useReadsLock };
