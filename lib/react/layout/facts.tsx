import { EMPTY_VALUE, RecordLink } from "@handijitcom/ui";
import { createContext, Fragment, useContext } from "react";
import type { ReactElement, ReactNode } from "react";

import { withWholeAmounts } from "./whole-amounts";

/** A word this short stands whole on any column. */
const SHORT_WORD = 12;
const IBAN = /^[A-Z]{2}\d{2}[A-Z\d]{11,30}$/u;

const IN_FOURS = /.{1,4}/gu;
const AT_MARKS = /[./_-]*[^@./_-]*@?/gu;

/**
 * The parts of a long word a line may end between: an IBAN's fours, else at "@", ".", "/", "-" and "_". A
 * figure ("12.500.000,00") is one part.
 */
const partsOf = (word: string): readonly string[] =>
  word.length <= SHORT_WORD || !/\p{L}/u.test(word)
    ? [word]
    : Array.from(
        word.matchAll(IBAN.test(word) ? IN_FOURS : AT_MARKS),
        ([part]) => part
      ).filter((part) => part !== "");

/** A text whose long words (an e-mail address, an IBAN) break where a reader would break them. */
const breakable = (text: string): ReactNode =>
  text.split(/(\s+)/u).map((word, at) => (
    <Fragment key={at}>
      {partsOf(word).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </Fragment>
  ));

const isEmpty = (value: ReactNode): boolean =>
  value === null || value === undefined || value === "" || value === false;

/** Whether the group leaves out the facts without a value. */
const LeavesOutEmpty = createContext(false);

type FactProps = {
  /** What the value is ("E-posta"). */
  label: string;
  /** The value; nothing (`null`, `undefined`, `""`, `false`) reads "–". */
  children?: ReactNode;
  /** The value names another record: opens its page. One with no value is no link. */
  onOpen?: (() => void) | undefined;
  /** A line of its own (an address, a note). */
  isWide?: boolean;
  /** Without a value it is left out, instead of "–". Default: as its `Facts` says. */
  isOptional?: boolean;
  testId?: string;
};

/** One fact of `Facts`: its name, and its value right under it. */
const Fact = ({
  label,
  children,
  onOpen,
  isWide = false,
  isOptional,
  testId,
}: FactProps): ReactElement | null => {
  const leavesOutEmpty = useContext(LeavesOutEmpty);
  const isBlank = isEmpty(children);
  if (isBlank && (isOptional ?? leavesOutEmpty)) return null;
  const value =
    typeof children === "string"
      ? breakable(withWholeAmounts(children))
      : children;
  return (
    <div
      className={
        isWide ? "hd-facts__fact hd-facts__fact--wide" : "hd-facts__fact"
      }
      data-testid={testId}
    >
      <dt className="hd-facts__label">{label}</dt>
      <dd className="hd-facts__value">
        {isBlank ? (
          EMPTY_VALUE
        ) : onOpen === undefined ? (
          value
        ) : (
          <RecordLink onOpen={onOpen}>{value}</RecordLink>
        )}
      </dd>
    </div>
  );
};

type FactsProps = {
  /** `Fact`s, in the order they are read. */
  children: ReactNode;
  /** Every fact without a value is left out, instead of "–"; with none left there is no list. */
  isOptional?: boolean;
  testId?: string;
};

/**
 * What a record says of itself, only to be read (a summary tab, a drawer): as many `Fact`s beside each
 * other as fit, four at the most. In a form, beside fields, a value is ui's `ReadOnlyValue`, which stands level with them.
 */
const Facts = ({
  children,
  isOptional = false,
  testId,
}: FactsProps): ReactElement => (
  <LeavesOutEmpty.Provider value={isOptional}>
    <dl className="hd-facts" data-testid={testId}>
      {children}
    </dl>
  </LeavesOutEmpty.Provider>
);

export type { FactProps, FactsProps };
export { Fact, Facts };
