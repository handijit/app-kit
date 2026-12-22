import { createContext, useContext, useId } from "react";
import type { ReactElement, ReactNode } from "react";

/**
 * The order rules of TASARIM §6: everything on a page sits in a card and blocks keep one
 * rhythm. A card inside a card draws no second frame: it lays its parts out
 * with the same rhythm, flat.
 */
const InCard = createContext(false);

/** The content is already inside a card (a record's tab, a settings card, the side summary). */
const useInCard = (): boolean => useContext(InCard);

/** Marks its children as inside a card, for a container that draws a card itself. */
const CardScope = ({ children }: { children: ReactNode }): ReactElement => (
  <InCard.Provider value>{children}</InCard.Provider>
);

type CardHeadProps = { title?: string; actions?: ReactNode; titleId: string };

const CardHead = ({
  title,
  actions,
  titleId,
}: CardHeadProps): ReactElement | null =>
  title === undefined && actions === undefined ? null : (
    <div className="hd-card__head">
      {title !== undefined && (
        <h2 id={titleId} className="hd-card__title">
          {title}
        </h2>
      )}
      {actions !== undefined && <div className="hd-card__tools">{actions}</div>}
    </div>
  );

type ContentCardProps = {
  /** The card's heading (18/600). */
  title?: string;
  /** Actions at the heading's right (secondary buttons). */
  actions?: ReactNode;
  children: ReactNode;
  testId?: string;
};

/**
 * A card of the page: the white surface, a hairline, 14px corners, the card padding, its
 * parts one rhythm apart. Inside another card it is flat.
 */
const ContentCard = ({
  title,
  actions,
  children,
  testId,
}: ContentCardProps): ReactElement => {
  const isFlat = useInCard();
  const titleId = useId();
  return (
    <section
      className={isFlat ? "hd-card hd-card--flat" : "hd-card"}
      aria-labelledby={title === undefined ? undefined : titleId}
      data-testid={testId}
    >
      <CardHead title={title} actions={actions} titleId={titleId} />
      <CardScope>{children}</CardScope>
    </section>
  );
};

type TableCardProps = {
  /** The table's heading ("Kalemler"). */
  title?: string;
  /** The table's actions ("Kalem ekle"): above the table, in the card. */
  toolbar?: ReactNode;
  /** The table (ui `DataTable`, `VirtualTable`) or its empty state. */
  children: ReactNode;
  /** The totals under the table (ui `TotalsList`), at the card's right. */
  totals?: ReactNode;
  /** A line at the card's foot (a count, a hint). */
  footer?: ReactNode;
  /**
   * 7.3: the card takes the height its page leaves and the table scrolls inside it, for a
   * `VirtualTable`. Default false: the card is as tall as its table.
   */
  isFill?: boolean;
  testId?: string;
};

/**
 * A table with its toolbar and its totals as one card. On its own the table runs edge to
 * edge (the card is its frame, `data-ui-flush`) and the toolbar and totals sit in padded bands;
 * inside another card the parts stack one rhythm apart and the table keeps its own frame.
 */
const TableCard = ({
  title,
  toolbar,
  children,
  totals,
  footer,
  isFill = false,
  testId,
}: TableCardProps): ReactElement => {
  const isFlat = useInCard();
  const titleId = useId();
  return (
    <section
      className={`hd-card hd-card--table${isFlat ? " hd-card--flat" : ""}${isFill ? " hd-card--fill" : ""}`}
      aria-labelledby={title === undefined ? undefined : titleId}
      data-testid={testId}
    >
      <CardHead title={title} actions={toolbar} titleId={titleId} />
      <div className="hd-card__table" data-ui-flush={isFlat ? undefined : ""}>
        {children}
      </div>
      {totals !== undefined && <div className="hd-card__totals">{totals}</div>}
      {footer !== undefined && <div className="hd-card__footer">{footer}</div>}
    </section>
  );
};

export type { ContentCardProps, TableCardProps };
export { CardScope, ContentCard, TableCard, useInCard };
