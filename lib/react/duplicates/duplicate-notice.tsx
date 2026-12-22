import { Alert, Button, RecordLink, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

/** A record that looks like the one being written. */
type DuplicateCandidate = {
  readonly id: string;
  /** Its name ("Ayşe Yılmaz"). */
  readonly label: string;
  /** What is the same ("0532 123 45 67", "Vergi no 1234567890"). */
  readonly detail?: string;
};

type DuplicateNoticeProps = {
  /** The records found; none draws nothing. */
  candidates: readonly DuplicateCandidate[];
  /** Opens a found record's page. */
  onOpen: (id: string) => void;
  /** Takes the found record instead of writing a new one. */
  onUse?: (id: string) => void;
  /** The heading; default "Bu bilgilerle bir kayıt var". */
  title?: string;
  testId?: string;
};

/**
 * "Bu bilgilerle bir kayıt var" (7.2): the records that share the phone, the tax number or the
 * identity number being typed, each to be opened or taken instead. It only tells: saving stays
 * possible, two people may share a phone.
 */
const DuplicateNotice = ({
  candidates,
  onOpen,
  onUse,
  title,
  testId,
}: DuplicateNoticeProps): ReactElement | null => {
  const words = useAppKit().labels.duplicates;
  if (candidates.length === 0) return null;
  return (
    <Alert
      tone="info"
      title={title ?? words.title}
      {...(testId === undefined ? {} : { testId })}
    >
      <ul className="hd-duplicates">
        {candidates.map(({ id, label, detail }) => (
          <li key={id} className="hd-duplicates__item">
            <span className="hd-duplicates__name">
              <RecordLink onOpen={() => onOpen(id)}>{label}</RecordLink>
              {detail !== undefined && <span>{detail}</span>}
            </span>
            {onUse !== undefined && (
              <Button
                type="button"
                variant={UIVariant.SECONDARY}
                size={UISize.SMALL}
                aria-label={words.useOf(label)}
                onClick={() => onUse(id)}
              >
                {words.use}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Alert>
  );
};

export type { DuplicateCandidate, DuplicateNoticeProps };
export { DuplicateNotice };
