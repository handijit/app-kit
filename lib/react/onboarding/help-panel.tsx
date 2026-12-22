import {
  Button,
  Drawer,
  EmptyState,
  Input,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { KeyBinding } from "@handijitcom/app-kit";
import { foldTurkish } from "@handijitcom/tr";
import { useId, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { ArrowLeft, Search } from "react-bootstrap-icons";

import { KeyboardMap } from "../keymap/keyboard-map";
import { useAppKit } from "../provider/app-kit-provider";
import { searchHelp } from "./help-search";
import type { HelpArticle } from "./help-search";

type HelpPanelProps<Route> = {
  isOpen: boolean;
  onClose: () => void;
  topics: readonly HelpArticle<Route>[];
  /** The open screen: its topics come first ("Bu ekran"). */
  screen?: string;
  /** Opens a topic's screen; without it the article has no button. */
  onNavigate?: (route: Route) => void;
  /** The box at the panel's foot: how to reach support ("Yanıt bulamadınız mı? …"). */
  support?: ReactNode;
  /**
   * 4.4 (TASARIM §11 "Rehber turları"): the guided tours, listed first: the general one and one
   * per main task. Each starts with `onStartTour`.
   */
  tours?: readonly { id: string; title: string; summary?: string }[];
  onStartTour?: (id: string) => void;
  /** The keyboard shortcuts, listed after the topics and searched with them. */
  shortcuts?: readonly KeyBinding[];
  testId?: string;
};

/**
 * The help centre (TASARIM §11): a panel from the right, opened by "Yardım" and F1; searchable and
 * offline (the topics ship with the program), the open screen's topics first, an article with the
 * way to its screen.
 */
const HelpPanel = <Route,>({
  isOpen,
  onClose,
  topics,
  screen,
  onNavigate,
  support,
  tours = [],
  onStartTour,
  shortcuts = [],
  testId,
}: HelpPanelProps<Route>): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.help;
  const tourWords = labels.templates.tours;
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const searchId = useId();
  const open = topics.find((topic) => topic.id === openId);
  const hits = searchHelp(topics, query, screen);
  const here =
    query === ""
      ? hits.filter(
          (topic) =>
            screen !== undefined && (topic.screens ?? []).includes(screen)
        )
      : [];
  const rest = hits.filter((topic) => !here.includes(topic));
  const folded = foldTurkish(query.trim());
  const keys = shortcuts.filter(({ label }) =>
    foldTurkish(label).includes(folded)
  );

  const list = (
    heading: string,
    items: readonly HelpArticle<Route>[]
  ): ReactElement | null =>
    items.length === 0 ? null : (
      <section className="hd-help-panel__group">
        <h3 className="hd-help-panel__heading">{heading}</h3>
        <ul className="hd-help-panel__list">
          {items.map((topic) => (
            <li key={topic.id}>
              <button
                type="button"
                className="hd-help-panel__topic"
                onClick={() => setOpenId(topic.id)}
              >
                <span className="hd-help-panel__text">
                  <span className="hd-help-panel__title">{topic.title}</span>
                  <span className="hd-help-panel__summary">
                    {topic.summary}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={open?.title ?? words.title}
      closeLabel={words.close}
      size="sm"
      testId={testId}
    >
      {open === undefined ? (
        <div className="hd-help-panel">
          <label htmlFor={searchId} className="hd-visually-hidden">
            {words.search}
          </label>
          <Input
            id={searchId}
            type="search"
            value={query}
            placeholder={words.searchPlaceholder}
            prefix={<Search aria-hidden="true" />}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query === "" && tours.length > 0 && onStartTour !== undefined && (
            <section className="hd-help-panel__group">
              <h3 className="hd-help-panel__heading">{tourWords.heading}</h3>
              <ul className="hd-help-panel__list">
                {tours.map((tour) => (
                  <li key={tour.id}>
                    <button
                      type="button"
                      className="hd-help-panel__topic"
                      data-qa-tour={tour.id}
                      data-qa-tour-title={tour.title}
                      onClick={() => onStartTour(tour.id)}
                    >
                      <span className="hd-help-panel__text">
                        <span className="hd-help-panel__title">
                          {tour.title}
                        </span>
                        {tour.summary !== undefined && (
                          <span className="hd-help-panel__summary">
                            {tour.summary}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {hits.length === 0 && keys.length === 0 ? (
            <EmptyState title={words.empty} size="sm" />
          ) : (
            <>
              {list(words.related, here)}
              {list(words.allTopics, rest)}
              {keys.length > 0 && (
                <KeyboardMap bindings={keys} isSearchable={false} />
              )}
            </>
          )}
          {support !== undefined && (
            <div className="hd-help-panel__support">{support}</div>
          )}
        </div>
      ) : (
        <article className="hd-help-panel__article">
          <Button
            type="button"
            variant={UIVariant.GHOST}
            size={UISize.SMALL}
            startIcon={<ArrowLeft aria-hidden="true" />}
            onClick={() => setOpenId(null)}
          >
            {words.back}
          </Button>
          <div className="hd-help-panel__body">{open.body}</div>
          {open.route !== undefined && onNavigate !== undefined && (
            <Button
              type="button"
              variant={UIVariant.SECONDARY}
              size={UISize.MEDIUM}
              onClick={() => {
                onNavigate(open.route as Route);
                onClose();
              }}
            >
              {words.openScreen}
            </Button>
          )}
        </article>
      )}
    </Drawer>
  );
};

export type { HelpPanelProps };
export { HelpPanel };
