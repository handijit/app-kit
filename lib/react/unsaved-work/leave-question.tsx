import { ConfirmDialog } from "@handijitcom/ui";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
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

/** A draft inside a tab of a record: whether it holds something, and what lets the move through. */
type TabDraft = { isDirty: () => boolean; release: () => void };
const TabDraftContext = createContext<((draft: TabDraft) => () => void) | null>(
  null
);

/** A record's tabs asked before a change drops a draft that lives in the tab on view. */
type TabLeave = {
  /** What the tab's drafts register with (`TabDraftContext`). */
  register: (draft: TabDraft) => () => void;
  /** Changes the tab, or asks first. */
  change: (id: string) => void;
  /** The question while it is asked. */
  question: ReactElement | null;
};

/** A draft kept above the tabs is not asked about: a change of tab does not drop it. */
const useTabLeave = (onChange: (id: string) => void): TabLeave => {
  const [asked, setAsked] = useState<string | null>(null);
  const [drafts] = useState(() => new Set<TabDraft>());
  const register = useCallback(
    (draft: TabDraft) => {
      drafts.add(draft);
      return () => {
        drafts.delete(draft);
      };
    },
    [drafts]
  );
  return {
    register,
    change: (id) => {
      if ([...drafts].some((draft) => draft.isDirty())) setAsked(id);
      else onChange(id);
    },
    question:
      asked === null ? null : (
        <UnsavedQuestion
          onStay={() => setAsked(null)}
          onLeave={() => {
            setAsked(null);
            for (const draft of drafts) draft.release();
            onChange(asked);
          }}
        />
      ),
  };
};

/** Whether the content is a `ListPage`'s `panel`, a tab that is not its records (8.1). */
const useInPanel = (): boolean => useContext(PanelLeaveContext) !== null;

/**
 * Asks before a move between screens, or the window's close, drops the unsaved changes of the cards
 * beside it: `<LeaveQuestion isDirty={isDirty} />` anywhere in a screen that keeps a draft of its own. Inside a
 * `ListPage`'s panel and in a tab of `RecordPage` the page asks for a change of tab too and releases
 * this guard.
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
  const registerDraft = useContext(TabDraftContext);
  const dirty = useRef(isDirty);
  useEffect(() => {
    dirty.current = isDirty;
  }, [isDirty]);
  useEffect(
    () => registerDraft?.({ isDirty: () => dirty.current, release }),
    [registerDraft, release]
  );
  return isAsking ? <UnsavedQuestion onStay={stay} onLeave={proceed} /> : null;
};

export {
  LeaveQuestion,
  PanelLeaveContext,
  TabDraftContext,
  UnsavedQuestion,
  useInPanel,
  useTabLeave,
};
export type { RegisterRelease };
