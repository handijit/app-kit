import { RecordLink } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

type CellTextProps = {
  readonly text: string | null | undefined;
  /** Opens the record the text names: the words are its link. */
  readonly onOpen?: (() => void) | undefined;
  /** In a table whose rows all stand as tall (`isVirtualized`): three lines at most, the rest in its tip. */
  readonly isClamped?: boolean;
};

/** The longest text with spaces that is still read as a code: a plate, a room, "İş emri IE000038". */
const LONGEST_CODE = 16;

/** A number written with dashes ("TH-2026-000123") among the words of a longer text. */
const DASHED = /(\S*\d\S*-\S*|\S*-\S*\d\S*)/u;

/** The words of a long text, each dashed number of it in one piece. */
const wordsOf = (text: string): ReactNode => {
  const parts = text.split(DASHED);
  return parts.length === 1
    ? text
    : parts.map((part, index) =>
        index % 2 === 0 ? (
          part
        ) : (
          <span key={index} className="hd-cell-text--code">
            {part}
          </span>
        )
      );
};

/**
 * The text of a `DataTable` cell beside amounts (8.40.1): a code is read whole, on one line; a longer
 * text (a person, a firm) takes a second line, so that it does not push the amounts out of sight.
 * Nothing for no text.
 */
const CellText = ({
  text,
  onOpen,
  isClamped = false,
}: CellTextProps): ReactElement | null => {
  if (text === null || text === undefined || text === "") return null;
  const isCode = text.length <= LONGEST_CODE || !/\s/u.test(text);
  const words = isCode ? text : wordsOf(text);
  const isCut = isClamped && !isCode;
  return (
    <span
      className={
        isCode
          ? "hd-cell-text--code"
          : isCut
            ? "hd-cell-text hd-cell-text--clamped"
            : "hd-cell-text"
      }
      title={isCut ? text : undefined}
    >
      {onOpen === undefined ? (
        words
      ) : (
        <RecordLink onOpen={onOpen}>{words}</RecordLink>
      )}
    </span>
  );
};

export type { CellTextProps };
export { CellText };
