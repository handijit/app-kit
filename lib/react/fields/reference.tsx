import { RecordLink } from "@handijitcom/ui";
import type { ReactNode } from "react";

type ReferenceProps = {
  readonly text: string | null | undefined;
  /** Opens the record's page; none: plain text. */
  readonly onOpen?: (() => void) | undefined;
};

/**
 * Another record named on a screen (TASARIM §6): its words as ui's `RecordLink` opening its page;
 * plain text when it has no page to open, "–" when there is nothing to name.
 */
const Reference = ({ text, onOpen }: ReferenceProps): ReactNode => {
  if (text === null || text === undefined || text === "") return "–";
  return onOpen === undefined ? (
    text
  ) : (
    <RecordLink onOpen={onOpen}>{text}</RecordLink>
  );
};

export type { ReferenceProps };
export { Reference };
