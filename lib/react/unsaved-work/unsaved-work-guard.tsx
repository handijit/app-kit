import { useEffect } from "react";
import type { ReactElement } from "react";

import { UnsavedQuestion } from "./unsaved-question";
import {
  answerLossQuestion,
  hasUnsavedWork,
  saveAtLossQuestion,
  useCanSaveUnsavedWork,
  useLossQuestion,
} from "./unsaved-work";

/**
 * The question before a session exit drops a screen's unsaved changes (a change of user,
 * signing out, another user at a lock), and the window's own close: while something is unsaved
 * the page refuses to unload (`beforeunload`), Electron emits `will-prevent-unload`, and main
 * asks with `DEFAULT_LABELS.unload`. Render it once, beside the work and outside any inert
 * wrapper, so that it answers while the work is locked.
 */
const UnsavedWorkGuard = (): ReactElement => {
  const question = useLossQuestion();
  const canSave = useCanSaveUnsavedWork();

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (!hasUnsavedWork()) return;
      event.preventDefault();
      // Chromium (and so Electron) reads the return value too.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  return (
    <UnsavedQuestion
      isOpen={question !== null}
      isClosing={question?.isClosing === true}
      onStay={() => {
        answerLossQuestion(false);
      }}
      onLeave={() => {
        answerLossQuestion(true);
      }}
      onSave={canSave ? () => void saveAtLossQuestion() : undefined}
    />
  );
};

export { UnsavedWorkGuard };
