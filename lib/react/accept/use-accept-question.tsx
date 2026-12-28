import { ConfirmDialog } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { useOnScreen } from "../platform/use-on-screen";
import { useAppKit } from "../provider/app-kit-provider";

/** The questions answered with yes, spread over a write's input; empty when none was asked. */
type AcceptedAnswers = { accept?: string[] };

type AcceptQuestion = {
  /**
   * Runs a write; one refused with a question (`details.accept`) is asked and, on yes, run again
   * with that word. Null: the user said no and nothing was written.
   */
  readonly write: <Result>(
    run: (yes: AcceptedAnswers) => Promise<Result>
  ) => Promise<Result | null>;
  /** The question while it is asked: draw it outside the form's own element. */
  readonly question: ReactElement | null;
};

/** The word a refusal is answered with, by its shape: every layer throws a class of its own. */
const wordOf = (cause: unknown): string | null => {
  const word = (cause as { details?: { accept?: unknown } } | null)?.details
    ?.accept;
  return typeof word === "string" ? word : null;
};

/**
 * Main's "Yine de yazılsın mı?" (`details.accept`, the refusal's sentence is the question) as a
 * question with a yes and a no. A word already said yes to is not asked again: the refusal then
 * stands, as it does when the form left the screen meanwhile.
 */
const useAcceptQuestion = (): AcceptQuestion => {
  const words = useAppKit().labels.acceptQuestion;
  const isOnScreen = useOnScreen();
  const [asked, setAsked] = useState<{
    sentence: string;
    answer: (isYes: boolean) => void;
  } | null>(null);

  const write: AcceptQuestion["write"] = async (run) => {
    const accept: string[] = [];
    for (;;)
      try {
        return await run(accept.length === 0 ? {} : { accept: [...accept] });
      } catch (cause) {
        const word = wordOf(cause);
        if (word === null || accept.includes(word) || !isOnScreen())
          throw cause;
        const isYes = await new Promise<boolean>((answer) => {
          setAsked({ sentence: (cause as Error).message, answer });
        });
        setAsked(null);
        if (!isYes) return null;
        accept.push(word);
      }
  };

  return {
    write,
    question:
      asked === null ? null : (
        <ConfirmDialog
          isOpen
          onClose={() => asked.answer(false)}
          onConfirm={() => asked.answer(true)}
          title={words.title}
          description={asked.sentence}
          confirmLabel={words.confirm}
          cancelLabel={words.cancel}
          variant="warning"
        />
      ),
  };
};

export type { AcceptedAnswers, AcceptQuestion };
export { useAcceptQuestion };
