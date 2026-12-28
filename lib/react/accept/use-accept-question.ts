import { useCallback, useEffect, useRef } from "react";

import { useOnScreen } from "../platform/use-on-screen";
import { useAsk } from "./accept-question-host";
import type { AskedQuestion } from "./accept-question-host";

/** The questions answered with yes, spread over a write's input; empty when none was asked. */
type AcceptedAnswers = { accept?: string[] };

/**
 * Runs a write; one refused with a question (`details.accept`) is asked and, on "Evet, yine de",
 * run again with that word. Null: the person went back to correct it and nothing was written.
 */
type AcceptWrite = <Result>(
  run: (yes: AcceptedAnswers) => Promise<Result>
) => Promise<Result | null>;

/** A text of a refusal's details, by its shape: every layer throws a class of its own. */
const detailOf = (cause: unknown, key: "accept" | "field"): string | null => {
  const text = (
    cause as { details?: Partial<Record<typeof key, unknown>> } | null
  )?.details?.[key];
  return typeof text === "string" ? text : null;
};

/** The refusals the person went back to correct: already said, by the question. */
const corrected = new WeakSet<object>();

/** Whether the person answered this refusal's question with "Düzelt": a form says nothing more. */
const isBeingCorrected = (cause: unknown): boolean =>
  typeof cause === "object" && cause !== null && corrected.has(cause);

/**
 * Main's question about what may be a slip of the hand (`details.accept`, the refusal's sentence is
 * the question), drawn by `AppKitProvider`. "Düzelt" goes back to the box `details.field` names,
 * else the last one typed in, its text selected. A word already said yes to is not asked again: the
 * refusal then stands, as it does when the form left the screen or has no provider over it.
 */
const useAcceptQuestion = (): AcceptWrite => {
  const ask = useAsk();
  const isOnScreen = useOnScreen();
  const open = useRef<AskedQuestion | null>(null);
  useEffect(
    () => () => {
      open.current?.withdraw();
    },
    []
  );
  return useCallback<AcceptWrite>(
    async (run) => {
      const accept: string[] = [];
      for (;;)
        try {
          return await run(accept.length === 0 ? {} : { accept: [...accept] });
        } catch (cause) {
          const word = detailOf(cause, "accept");
          if (
            ask === null ||
            word === null ||
            accept.includes(word) ||
            !isOnScreen()
          )
            throw cause;
          open.current = ask(
            (cause as Error).message,
            detailOf(cause, "field")
          );
          const isYes = await open.current.answer;
          open.current = null;
          if (!isYes) {
            corrected.add(cause as object);
            return null;
          }
          accept.push(word);
        }
    },
    [ask, isOnScreen]
  );
};

export type { AcceptedAnswers, AcceptWrite };
export { isBeingCorrected, useAcceptQuestion };
