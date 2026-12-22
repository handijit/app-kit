import { ConfirmDialog } from "@handijitcom/ui";
import { createContext, useContext, useEffect } from "react";
import type { ReactElement } from "react";

import type { LeaveGuard } from "../navigation/navigation";
import { useOptionalLeaveGuard } from "../navigation/navigation";
import { useAppKit } from "../provider/app-kit-provider";

type UnsavedQuestionProps = {
  onStay: () => void;
  onLeave: () => void;
};

/** "Kaydedilmemiş değişiklikler var": the one question before a screen's changes are dropped. */
const UnsavedQuestion = ({
  onStay,
  onLeave,
}: UnsavedQuestionProps): ReactElement => {
  const words = useAppKit().labels.unsavedWork;
  return (
    <ConfirmDialog
      isOpen
      onClose={onStay}
      onConfirm={onLeave}
      title={words.title}
      description={words.description}
      confirmLabel={words.confirm}
      cancelLabel={words.cancel}
      variant="warning"
    />
  );
};

/** Registers what lets the panel's next move through, once its tab strip has asked. */
type RegisterRelease = (release: () => void) => () => void;

const PanelLeaveContext = createContext<RegisterRelease | null>(null);

/** Whether the content is a `ListPage`'s `panel`, a tab that is not its records (8.1). */
const useInPanel = (): boolean => useContext(PanelLeaveContext) !== null;

/**
 * Asks before a move between screens drops the unsaved changes of the cards beside it. Inside a
 * `ListPage`'s panel the page asks for a change of tab itself and releases this guard.
 */
const LeaveQuestion = ({
  isDirty,
}: {
  isDirty: boolean;
}): ReactElement | null => {
  const { isAsking, proceed, stay, release } = useOptionalLeaveGuard(
    isDirty
  ) as LeaveGuard; // asked only inside a provider, which has them
  const register = useContext(PanelLeaveContext);
  useEffect(() => register?.(release), [register, release]);
  return isAsking ? <UnsavedQuestion onStay={stay} onLeave={proceed} /> : null;
};

export { LeaveQuestion, PanelLeaveContext, UnsavedQuestion, useInPanel };
export type { RegisterRelease };
