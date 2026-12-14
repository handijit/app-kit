import { Button, StatusBadge, UISize, UIVariant } from "@handijitcom/ui";
import type { StatusTone } from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";
import { ChevronRight } from "react-bootstrap-icons";

import { PatternState } from "../patterns/pattern-state";
import { useAppKit } from "../provider/app-kit-provider";
import { TemplateHeader } from "./template-header";

/** A counted tile of the home page: it opens its filtered list. */
type HomeTile = {
  id: string;
  /** What is counted, in the user's words ("Onay bekleyen"). */
  label: string;
  count: number;
  /** The role of the state it counts (TASARIM §7); drawn as a mark, the label carries the meaning. */
  tone?: StatusTone;
  /** Opens the list filtered to these records. */
  onOpen: () => void;
};

/** A row of the waiting work. */
type HomeListItem = {
  id: string;
  /** The record in human words ("34 ABC 123 · Ahmet Yılmaz"). */
  title: string;
  /** One line of facts ("Kabul 09:30"). */
  meta?: string;
  status?: { label: string; tone: StatusTone };
  /** Opens the record. */
  onOpen: () => void;
};

/** The one big action of the day ("Araç kabul"). */
type HomeAction = { label: string; onClick: () => void; icon?: ReactNode };

type HomePageProps = {
  /** Default `templates.home.title` ("Bugün"). */
  title?: string;
  /** One line under the title (the date, the company). */
  subtitle?: ReactNode;
  /** The day's main action, the page's one primary (44px in the app density). */
  primaryAction: HomeAction;
  /** 3–4 counted tiles, each opening its filtered list. */
  tiles: readonly HomeTile[];
  /** The waiting work, most urgent first; at most 10 rows are drawn. */
  nextUp: readonly HomeListItem[];
  /** The heading over it (default "Sırada ne var?"). */
  nextUpTitle?: string;
  /** Opens the whole list ("Tümü"). */
  onShowAll?: () => void;
  /** An empty list says what to do: its sentence and, optionally, the action. */
  emptyNextUp?: { text: string; action?: HomeAction };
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
 * The home page, "Bugün" (TASARIM §3): it answers "what do I do now?" — the day's one big action,
 * 3–4 counted tiles that open their filtered lists, the waiting work (10 rows and "Tümü"), the
 * start checklist while it lasts. No charts here: they are in Reports.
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
  checklist,
  tip,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: HomePageProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.home;
  const rows = nextUp.slice(0, HOME_LIST_LIMIT);
  const nextId = useId();
  return (
    <section className="hd-tpl hd-tpl--home" data-testid={testId}>
      <TemplateHeader
        title={title ?? words.title}
        subtitle={subtitle}
        actions={
          <Button
            variant={UIVariant.PRIMARY}
            size={UISize.MEDIUM}
            startIcon={primaryAction.icon}
            onClick={primaryAction.onClick}
          >
            {primaryAction.label}
          </Button>
        }
      />
      {tip}
      <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
        {checklist}
        <ul className="hd-home__tiles" aria-label={words.tiles}>
          {tiles.map((tile) => (
            <li key={tile.id}>
              <button
                type="button"
                className="hd-home__tile"
                data-tone={tile.tone}
                onClick={tile.onOpen}
              >
                <span className="hd-home__count">{tile.count}</span>
                <span className="hd-home__label">{tile.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <section className="hd-home__next" aria-labelledby={nextId}>
          <header className="hd-home__next-head">
            <h3 id={nextId} className="hd-tpl__section-title">
              {nextUpTitle ?? words.nextUp}
            </h3>
            {onShowAll !== undefined && rows.length > 0 && (
              <Button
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
              {emptyNextUp?.action !== undefined && (
                <Button
                  variant={UIVariant.SECONDARY}
                  size={UISize.MEDIUM}
                  onClick={emptyNextUp.action.onClick}
                >
                  {emptyNextUp.action.label}
                </Button>
              )}
            </div>
          ) : (
            <ul className="hd-home__list">
              {rows.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="hd-home__row"
                    onClick={item.onOpen}
                  >
                    <span className="hd-home__row-text">
                      <span className="hd-home__row-title">{item.title}</span>
                      {item.meta !== undefined && (
                        <span className="hd-home__row-meta">{item.meta}</span>
                      )}
                    </span>
                    {item.status !== undefined && (
                      <StatusBadge tone={item.status.tone}>
                        {item.status.label}
                      </StatusBadge>
                    )}
                    <ChevronRight
                      className="hd-home__row-chevron"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </PatternState>
    </section>
  );
};

export type { HomeAction, HomeListItem, HomePageProps, HomeTile };
export { HOME_LIST_LIMIT, HomePage };
