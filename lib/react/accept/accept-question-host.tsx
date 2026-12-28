import type { AppKitLabels } from "@handijitcom/app-kit";
import { Button, Modal, UISize, UIVariant } from "@handijitcom/ui";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactElement, ReactNode } from "react";
import { ExclamationTriangleFill } from "react-bootstrap-icons";

import { useBoxToCorrect } from "./box-to-correct";

type AskedQuestion = {
  readonly answer: Promise<boolean>;
  /** The form that asked has gone: the question goes with it, as a no. */
  readonly withdraw: () => void;
};

/** Asks; `field` names the box a no goes back to, `confirm` is the yes in the question's own words. */
type Ask = (
  sentence: string,
  field: string | null,
  confirm?: string
) => AskedQuestion;

const AskContext = createContext<Ask | null>(null);

type Asked = {
  readonly sentence: string;
  readonly confirm: string | undefined;
  readonly settle: (isYes: boolean) => void;
};

/**
 * Draws the questions of the screens under it (`useAcceptQuestion`), over whatever is open. The
 * main button, which Enter presses, goes back to correct what may be a slip of the hand.
 */
const AcceptQuestionHost = ({
  words,
  children,
}: {
  readonly words: AppKitLabels["acceptQuestion"];
  readonly children: ReactNode;
}): ReactElement => {
  const correct = useBoxToCorrect();
  const [asked, setAsked] = useState<Asked | null>(null);
  /** What to go back to once the question is off the screen and has given its focus back. */
  const wanted = useRef<{ readonly field: string | null } | null>(null);
  useEffect(() => {
    if (asked !== null || wanted.current === null) return;
    const { field } = wanted.current;
    wanted.current = null;
    correct(field);
  }, [asked, correct]);

  const ask = useCallback<Ask>((sentence, field, confirm) => {
    let close!: (isYes: boolean) => void;
    const answer = new Promise<boolean>((resolve) => {
      close = (isYes) => {
        setAsked(null);
        resolve(isYes);
      };
    });
    setAsked({
      sentence,
      confirm,
      settle: (isYes) => {
        if (!isYes) wanted.current = { field };
        close(isYes);
      },
    });
    return { answer, withdraw: () => close(false) };
  }, []);

  return (
    <AskContext.Provider value={ask}>
      {children}
      {asked !== null && (
        <Modal
          isOpen
          onClose={() => asked.settle(false)}
          title={words.title}
          // More than one question is a line each.
          description={
            <span className="hd-accept-question">{asked.sentence}</span>
          }
          icon={<ExclamationTriangleFill aria-hidden />}
          tone="warning"
          size="compact"
          footer={
            <>
              <Button
                type="button"
                size={UISize.MEDIUM}
                variant={UIVariant.SECONDARY}
                onClick={() => asked.settle(true)}
              >
                {asked.confirm ?? words.confirm}
              </Button>
              <Button
                type="button"
                size={UISize.MEDIUM}
                variant={UIVariant.PRIMARY}
                data-ui-autofocus=""
                onClick={() => asked.settle(false)}
              >
                {words.cancel}
              </Button>
            </>
          }
        />
      )}
    </AskContext.Provider>
  );
};

/** Null outside an `AppKitProvider`, which draws the questions. */
const useAsk = (): Ask | null => useContext(AskContext);

/** Asks for the form it is used in and answers yes or no; the question leaves the screen with the form. */
type AskInForm = (...question: Parameters<Ask>) => Promise<boolean>;

/** `useAsk` for one form; null outside an `AppKitProvider`. */
const useFormQuestion = (): AskInForm | null => {
  const ask = useAsk();
  const open = useRef<AskedQuestion | null>(null);
  useEffect(
    () => () => {
      open.current?.withdraw();
    },
    []
  );
  return useMemo(
    () =>
      ask === null
        ? null
        : async (...question) => {
            open.current = ask(...question);
            const isYes = await open.current.answer;
            open.current = null;
            return isYes;
          },
    [ask]
  );
};

export { AcceptQuestionHost, useFormQuestion };
