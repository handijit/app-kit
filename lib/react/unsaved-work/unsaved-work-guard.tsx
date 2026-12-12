import { ConfirmDialog } from "@handijitcom/ui";
import { useEffect } from "react";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import {
  answerLossQuestion,
  hasUnsavedWork,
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
  const { labels } = useAppKit();
  const words = labels.unsavedWork;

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
    <ConfirmDialog
      isOpen={question !== null}
      onClose={() => {
        answerLossQuestion(false);
      }}
      onConfirm={() => {
        answerLossQuestion(true);
      }}
      title={words.title}
      description={words.description}
      confirmLabel={words.confirm}
      cancelLabel={words.cancel}
      variant="warning"
    />
  );
};

export { UnsavedWorkGuard };
