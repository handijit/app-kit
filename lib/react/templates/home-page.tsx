import {
  Button,
  RecordLink,
  StatusBadge,
  UISize,
  UIVariant,
  formatNumber,
} from "@handijitcom/ui";
import type { StatusTone } from "@handijitcom/ui";
import { useId, useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { ChevronRight } from "react-bootstrap-icons";

import { WriteButton } from "../read-only/write-button";
import { isNewRecordAction } from "../keymap/new-record";
import { isWriteAction } from "../read-only/write-lock";
import { MoreRows } from "../layout/more-rows";
import { PatternState } from "../patterns/pattern-state";
import { useAppKit } from "../provider/app-kit-provider";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { TemplateHeader } from "./template-header";

/** A counted tile of the home page: it opens its filtered list. */
type HomeTile = {
  id: string;
  /** What is counted, in the user's words ("Onay bekleyen"). */
  label: string;
  /** How many; or a sum as the user reads it ("12.450,00 TL"). */
  count: number | string;
  /** The role of the state it counts (TASARIM §7): the dot before the label. */
  tone?: StatusTone;
  /** The way on, under the count ("Müşteriyi ara"); default `templates.home.open`. */
  hint?: string;
  /** Opens the list filtered to these records. */
  onOpen: () => void;
};

/** A count as the user reads it ("1.250"); a sum comes written. */
const countText = (count: number | string): string =>
  typeof count === "number" ? formatNumber(count) : count;

/** The most tiles side by side: a label and a sum keep to one line in a fourth of a small window. */
const MOST_COLUMNS = 4;

/** The tiles in rows as even as they go: 6 stand three by three, 7 four and three. */
const columnsOf = (tiles: number): number =>
  Math.ceil(tiles / Math.ceil(tiles / MOST_COLUMNS));

/** An action of a waiting row ("Ara", "Haber ver"). */
type HomeAction = {
  label: string;
  /** 8.25.1: when it answers a promise the button is at work until then (`WriteButton`). */
  onClick: () => void | Promise<void>;
  icon?: ReactNode;
  /**
   * 7.3: whether it writes; a write is greyed with the reason while the program is read-only.
   * Default: the page's main action does (unless it prints), a row's does not.
   */
  isWrite?: boolean;
  /** 8.19: whether Ctrl+N presses the page's main action. Default: a label that begins with "Yeni". */
  isNew?: boolean;
};

/** A row of the waiting work. */
type HomeListItem = {
  id: string;
  /** The record's identity ("34 ABC 123"). */
  title: string;
  /** What is waiting, in one line ("Müşteri 2 saattir yanıt vermedi"). */
  meta?: string;
  /**
   * 4.3.1: the other records the row names (the customer, the vehicle), each a link to its
   * page, before `meta` on the row's line. The title opens the row's own record.
   */
  references?: readonly { label: string; onOpen: () => void }[];
  status?: { label: string; tone: StatusTone };
  /** 8.34: what it is about in money, as the user reads it ("1.250,00 TL"): at the end of the row. */
  amount?: string;
  /** Opens the record. */
  onOpen: () => void;
  /** The row's own next step; without it the title alone is the way into the record (8.20.1). */
  action?: HomeAction;
};

type HomePageProps = {
  /** Default `templates.home.title` ("Bugün"). */
  title?: string;
  /** One line under the title (the day, what is going on). */
  subtitle?: ReactNode;
  /** The day's main action, the page's one primary: in the top bar inside `AppShell`. */
  primaryAction: HomeAction;
  /** Counted tiles, each opening its filtered list; at most four stand side by side. */
  tiles: readonly HomeTile[];
  /** The waiting work, most urgent first; at most 10 rows are drawn. */
  nextUp: readonly HomeListItem[];
  /** The heading over it (default "Sırada ne var?"). */
  nextUpTitle?: string;
  /** Opens the whole list ("Tümü"). */
  onShowAll?: () => void;
  /** An empty list says what to do: its sentence and, optionally, a tip under it. */
  emptyNextUp?: { text: string; tip?: ReactNode };
  /** A card at the right of the waiting work (today's appointments): a third of the width. */
  aside?: ReactNode;
  /** The start checklist (`StartChecklist`) until it is done or hidden. */
  checklist?: ReactNode;
  /** The screen's one contextual tip (`ContextualTip`). */
  tip?: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/** How many waiting rows the home page draws before "Tümü". */
const HOME_LIST_LIMIT = 10;

/**
 * The home page, "Bugün" (TASARIM §3, the approved canvas): the day's one action in the top bar,
 * the title and a line about the day, counted tiles that open their filtered lists, the
 * waiting work with each row's own next step, an optional card beside it, the start checklist
 * while it lasts. No charts here: they are in Reports.
 */
const HomePage = ({
  title,
  subtitle,
  primaryAction,
  tiles,
  nextUp,
  nextUpTitle,
  onShowAll,
  emptyNextUp,
  aside,
  checklist,
  tip,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: HomePageProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.home;
  const [isWhole, setWhole] = useState(false);
  const rows = isWhole ? nextUp : nextUp.slice(0, HOME_LIST_LIMIT);
  const nextId = useId();
  const isInShell = useInShell();
  const primary = (
    <WriteButton
      type="button"
      variant={UIVariant.PRIMARY}
      size={UISize.MEDIUM}
      isWrite={isWriteAction(primaryAction)}
      isNew={isNewRecordAction(primaryAction)}
      startIcon={primaryAction.icon}
      onClick={primaryAction.onClick}
    >
      {primaryAction.label}
    </WriteButton>
  );
  return (
    <section className="hd-tpl hd-tpl--home" data-testid={testId}>
      {isInShell && <ShellBar actions={primary} />}
      <TemplateHeader
        title={title ?? words.title}
        subtitle={subtitle}
        actions={isInShell ? undefined : primary}
      />
      {tip}
      <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
        {checklist}
        {tiles.length > 0 && (
          <ul
            className="hd-home__tiles"
            aria-label={words.tiles}
            style={
              {
                "--app-tile-columns": columnsOf(tiles.length),
                // The longest sets the size of every figure.
                "--app-count-length": Math.max(
                  ...tiles.map(({ count }) => countText(count).length)
                ),
              } as CSSProperties
            }
          >
            {tiles.map((tile) => (
              <li key={tile.id}>
                <button
                  type="button"
                  className="hd-home__tile"
                  data-tone={tile.tone}
                  onClick={tile.onOpen}
                >
                  <span className="hd-home__label" title={tile.label}>
                    <span className="hd-home__label-text">{tile.label}</span>
                  </span>
                  <span className="hd-home__count">
                    {countText(tile.count)}
                  </span>
                  <span className="hd-home__hint">
                    {tile.hint ?? words.open} →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div
          className="hd-home__columns"
          data-has-aside={aside === undefined ? undefined : ""}
        >
          <section className="hd-home__next" aria-labelledby={nextId}>
            <header className="hd-home__next-head">
              <h2 id={nextId} className="hd-tpl__section-title">
                {nextUpTitle ?? words.nextUp}
              </h2>
              {onShowAll !== undefined && rows.length > 0 && (
                <Button
                  type="button"
                  variant={UIVariant.GHOST}
                  size={UISize.SMALL}
                  endIcon={<ChevronRight aria-hidden="true" />}
                  onClick={onShowAll}
                >
                  {words.showAll}
                </Button>
              )}
            </header>
            {rows.length === 0 ? (
              <div className="hd-home__empty">
                <p>{emptyNextUp?.text ?? words.nextUpEmpty}</p>
                {emptyNextUp?.tip}
              </div>
            ) : (
              <ul className="hd-home__list">
                {rows.map((item) => (
                  <li key={item.id} className="hd-home__row">
                    {item.title.trim() !== "" && (
                      <RecordLink
                        className="hd-home__row-title"
                        onOpen={item.onOpen}
                      >
                        {item.title}
                      </RecordLink>
                    )}
                    {item.status !== undefined && (
                      <StatusBadge
                        tone={item.status.tone}
                        className="hd-home__badge"
                      >
                        {item.status.label}
                      </StatusBadge>
                    )}
                    {/*
                      4.3.2: the references and the line, " · " between them as text; the whole
                      line is the cut line's tooltip.
                    */}
                    <span
                      className="hd-home__row-meta"
                      title={[
                        ...(item.references ?? []).map(({ label }) => label),
                        ...(item.meta === undefined ? [] : [item.meta]),
                      ].join(" · ")}
                    >
                      {(item.references ?? []).map((reference, index, all) => (
                        <span key={reference.label}>
                          <RecordLink onOpen={reference.onOpen}>
                            {reference.label}
                          </RecordLink>
                          {index < all.length - 1 || item.meta !== undefined
                            ? " · "
                            : ""}
                        </span>
                      ))}
                      {item.meta}
                    </span>
                    {item.amount !== undefined && (
                      <span className="hd-home__row-amount">{item.amount}</span>
                    )}
                    {/* A row with no name has no link: its button is the only way in. */}
                    {item.action === undefined && item.title.trim() === "" && (
                      <Button
                        type="button"
                        variant={UIVariant.SECONDARY}
                        size={UISize.SMALL}
                        className="hd-home__action"
                        onClick={item.onOpen}
                      >
                        {words.openRecord}
                      </Button>
                    )}
                    {item.action !== undefined && (
                      <WriteButton
                        type="button"
                        variant={UIVariant.SECONDARY}
                        size={UISize.SMALL}
                        isWrite={item.action.isWrite === true}
                        className="hd-home__action"
                        startIcon={item.action.icon}
                        onClick={item.action.onClick}
                      >
                        {item.action.label}
                      </WriteButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {nextUp.length > rows.length && onShowAll === undefined && (
              <MoreRows onMore={() => setWhole(true)}>
                {words.shown(rows.length, nextUp.length)}
              </MoreRows>
            )}
          </section>
          {aside !== undefined && <div className="hd-home__aside">{aside}</div>}
        </div>
      </PatternState>
    </section>
  );
};

export type { HomeAction, HomeListItem, HomePageProps, HomeTile };
export { HOME_LIST_LIMIT, HomePage };
