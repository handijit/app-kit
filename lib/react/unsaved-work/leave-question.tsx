import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactElement } from "react";
import { flushSync } from "react-dom";

import type { LeaveGuard } from "../navigation/navigation";
import { useOptionalLeaveGuard } from "../navigation/navigation";
import { UnsavedQuestion } from "./unsaved-question";
import { afterSaves, saveAll } from "./unsaved-work";
import type { SaveWork } from "./unsaved-work";

/** Registers what lets the panel's next move through, once its tab strip has asked. */
type RegisterRelease = (release: () => void) => () => void;

const PanelLeaveContext = createContext<RegisterRelease | null>(null);

/** A draft inside a tab of a record: whether it holds something, and what lets the move through. */
type TabDraft = {
  isDirty: () => boolean;
  release: () => void;
  /** Its save; null: it cannot be saved from the question. */
  save: () => SaveWork | null;
};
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
  const [asked, setAsked] = useState<{
    readonly id: string;
    readonly canSave: boolean;
  } | null>(null);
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
  const leave = (id: string): void => {
    setAsked(null);
    for (const draft of drafts) draft.release();
    onChange(id);
  };
  const unsaved = (): (SaveWork | null)[] =>
    [...drafts].filter((draft) => draft.isDirty()).map((draft) => draft.save());
  return {
    register,
    change: (id) =>
      afterSaves(unsaved().length > 0, () => {
        const saves = unsaved();
        if (saves.length === 0) onChange(id);
        else setAsked({ id, canSave: !saves.includes(null) });
      }),
    question:
      asked === null ? null : (
        <UnsavedQuestion
          onStay={() => setAsked(null)}
          onLeave={() => leave(asked.id)}
          onSave={
            asked.canSave
              ? () => {
                  // Closed first: the field a refused save goes to takes the focus.
                  flushSync(() => setAsked(null));
                  void saveAll(unsaved()).then((isSaved) => {
                    if (isSaved) leave(asked.id);
                  });
                }
              : undefined
          }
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
 * this guard. With `save`, the screen's own save, the question's main button is "Kaydet ve çık": it
 * goes on once `save` answers true; on false the screen stays, as after its own "Kaydet".
 */
const LeaveQuestion = ({
  isDirty,
  save,
}: {
  isDirty: boolean;
  save?: SaveWork | undefined;
}): ReactElement | null => {
  const { isAsking, proceed, stay, release, saveAndProceed } =
    useOptionalLeaveGuard(isDirty, save) as LeaveGuard; // asked only inside a provider, which has them
  const register = useContext(PanelLeaveContext);
  useEffect(() => register?.(release), [register, release]);
  const registerDraft = useContext(TabDraftContext);
  const draft = useRef({ isDirty, save });
  useEffect(() => {
    draft.current = { isDirty, save };
  });
  useEffect(
    () =>
      registerDraft?.({
        isDirty: () => draft.current.isDirty,
        save: () => draft.current.save ?? null,
        release,
      }),
    [registerDraft, release]
  );
  return isAsking ? (
    <UnsavedQuestion
      onStay={stay}
      onLeave={proceed}
      onSave={saveAndProceed ?? undefined}
    />
  ) : null;
};

export {
  LeaveQuestion,
  PanelLeaveContext,
  TabDraftContext,
  useInPanel,
  useTabLeave,
};
export type { RegisterRelease };
