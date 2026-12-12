import { formatDateTime } from "@handijitcom/app-kit";
import { Alert, Button, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { useRecordTexts } from "../texts";

type DraftNoticeProps = {
  /** `useDraft`'s `draft`; nothing is shown while it is null. */
  draft: { savedAt: number } | null;
  /** Puts the draft back into the form (`form.reset(restore())`). */
  onRestore: () => void;
  /** Throws it away (`discard`). */
  onDiscard: () => void;
  /** The time it was kept, as the screen writes it. Default "13.11.2026 14:05" in Istanbul. */
  formatTime?: (savedAt: number) => string;
};

/**
 * The offer at the top of a form that was closed half filled: "Yarım kalan bir taslak var
 * (13.11.2026 14:05)", with "Taslağı geri yükle" and "Taslağı sil" (`useDraft`).
 */
const DraftNotice = ({
  draft,
  onRestore,
  onDiscard,
  formatTime = (savedAt) => formatDateTime(savedAt),
}: DraftNoticeProps): ReactElement | null => {
  const words = useRecordTexts().drafts;
  if (draft === null) return null;
  return (
    <Alert
      tone="info"
      title={words.title}
      action={
        <span className="hd-draft-notice__actions">
          {/* The notice stands inside the form: its buttons never submit it. */}
          <Button
            type="button"
            variant={UIVariant.PRIMARY}
            size={UISize.SMALL}
            onClick={onRestore}
          >
            {words.restore}
          </Button>
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={onDiscard}
          >
            {words.discard}
          </Button>
        </span>
      }
    >
      {words.found(formatTime(draft.savedAt))}
    </Alert>
  );
};

export type { DraftNoticeProps };
export { DraftNotice };
