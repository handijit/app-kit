import {
  Button,
  EmptyState,
  IconButton,
  Input,
  Menu,
  Spinner,
  splitActions,
  StatusTabs,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { MenuItem, StatusTabItem } from "@handijitcom/ui";
import { useCallback, useId, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { flushSync } from "react-dom";
import { Funnel, Search, ThreeDots } from "react-bootstrap-icons";

import { CardScope } from "../layout/content-card";
import { useOpenTab } from "../navigation/open-tab-context";
import { PatternState } from "../patterns/pattern-state";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { useAppKit } from "../provider/app-kit-provider";
import { WriteButton } from "../read-only/write-button";
import { isNewRecordAction } from "../keymap/new-record";
import { isWriteAction, useWriteLock } from "../read-only/write-lock";
import {
  hasUnsavedWorkIn,
  saveUnsavedWork,
  useCanSaveUnsavedWork,
} from "../unsaved-work/unsaved-work";
import { UnsavedQuestion } from "../unsaved-work/unsaved-question";
import { PanelLeaveContext } from "../unsaved-work/leave-question";
import type { RegisterRelease } from "../unsaved-work/leave-question";
import { PanelListsProvider } from "./panel-lists";
import { useTabCounts } from "./tab-counts";
import { useWorking } from "../working/use-working";
import { TemplateHeader } from "./template-header";

/** An action with its label. */
type ListAction = {
  label: string;
  /** 8.25.1: when it answers a promise the button is at work until then (`WriteButton`). */
  onClick: () => void | Promise<void>;
  /**
   * 7.3: whether it writes; a write is greyed with the reason while the program is read-only.
   * Default true, but for a print action ("… yazdır", "PDF").
   */
  isWrite?: boolean;
  /** 8.19: whether Ctrl+N presses it. Default: a label that begins with "Yeni". */
  isNew?: boolean;
};

/** An action of the ⋯ menu. */
type ListMoreAction = Omit<MenuItem, "onSelect"> & {
  isWrite?: boolean;
  onSelect: () => void | Promise<void>;
};

type ListSearch = {
  value: string;
  onChange: (value: string) => void;
  /** What can be searched: "Plaka, müşteri ya da telefon". */
  placeholder: string;
};

/** The empty list says what is missing and offers its action (TASARIM §3). */
type ListEmpty = { title: string; description?: string; action?: ListAction };

type ListPageCommonProps = {
  /** The record kind in the plural ("İş emirleri"). */
  title: string;
  subtitle?: ReactNode;
  /** "Yeni …": the page's one primary, in the top bar inside `AppShell`. */
  primaryAction?: ListAction;
  /** Secondary actions at the title's right ("Excel'e aktar"). */
  actions?: ReactNode;
  /** The line under the table ("Atölyede 6 iş emri"; "Satıra tıklayınca iş emri açılır"). */
  footer?: { count: ReactNode; hint?: ReactNode };
  /**
   * 2–6 counted status tabs, the last one "Tümü" (TASARIM §3). A count not known yet is `null`;
   * left out, the tab has none. While the list loads again its last counts stay (8.17); the first
   * time, and after an error, no number is drawn and its room is kept.
   */
  tabs?: {
    items: readonly StatusTabItem[];
    activeId: string;
    onChange: (id: string) => void;
  };
  /** Opens the extra filters ("Süz"). */
  onOpenFilter?: () => void;
  /**
   * The ⋯ menu ("Silinenleri göster", export). A print action ("… yazdır", "PDF") stands beside
   * it as a visible button instead (ui's `isPrintAction`). One marked `isWrite`, and a destructive
   * one, is greyed with the reason while the program is read-only. One that answers a promise
   * (8.25.2) is at work until then: its button, or ⋯ while it is in the menu.
   */
  moreActions?: readonly ListMoreAction[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Nothing to show. */
  isEmpty?: boolean;
  /**
   * The search or a filter narrowed the list: an empty result offers "Süzgeci temizle". So does the
   * toolbar while the search box is empty (8.36.6): nothing else would say that records are left out.
   */
  isFiltered?: boolean;
  onClearFilter?: () => void;
  testId?: string;
};

/** The page on one of its lists. */
type ListPageListProps = {
  panel?: undefined;
  /** The search box, in the same place on every list: beside the tabs, at the right. */
  search: ListSearch;
  empty: ListEmpty;
  /** The table (ui's `DataTable`); a row click opens the record page. */
  children: ReactNode;
};

/** The page on a tab that is not its records: a small list, its "Kurallar" (8.0). */
type ListPagePanelProps = {
  /**
   * What the tab shows instead of the list: `RecordListSettings` or `RulesPanel`, each drawing its
   * own cards. The tab's own "Yeni …" stands where the list's does: `RecordListSettings` puts it
   * there itself (8.1), another panel's is `primaryAction`. The title and the tabs stay; the
   * search, "Süz", ⋯, the footer and the empty state are not drawn. A change of tab asks first
   * while the panel has unsaved changes.
   */
  panel: ReactNode;
  search?: ListSearch;
  empty?: ListEmpty;
  children?: ReactNode;
};

type ListPageProps = ListPageCommonProps &
  (ListPageListProps | ListPagePanelProps);

/**
 * The list page (TASARIM §3): title and "Yeni …", counted status tabs, the search box under them
 * at the left with "Süz" and ⋯ at the right, the table, and an empty state that offers the next
 * action — or, after a filter, "Süzgeci temizle". On a tab that holds a small list or the page's rules
 * `panel` takes the list's place (8.0).
 */
const ListPage = ({
  title,
  subtitle,
  primaryAction,
  actions,
  footer,
  tabs,
  search,
  onOpenFilter,
  moreActions = [],
  children,
  isLoading = false,
  error = null,
  onRetry,
  isEmpty = false,
  empty,
  isFiltered = false,
  onClearFilter,
  testId,
  panel,
}: ListPageProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.list;
  const lock = useWriteLock();
  // 4.1: print is never only behind ⋯; it stands beside it as a button.
  const { visible: visibleActions, menu: menuActions } = splitActions(
    moreActions.map(lock)
  );
  // The menu closes at the press: ⋯ says for its actions that one is at work.
  const { isWorking, start } = useWorking();
  const isMenuWorking = menuActions.some(({ id }) => isWorking(id));
  // An empty box would still take the toolbar's gap after the search.
  const hasTools =
    onOpenFilter !== undefined ||
    visibleActions.length > 0 ||
    menuActions.length > 0;
  const listId = useId();
  const tabItems = useTabCounts(title, tabs?.items ?? [], {
    isLoading,
    isFailed: error !== null,
  });
  const isInShell = useInShell();
  const searchId = useId();
  const primary =
    primaryAction === undefined ? null : (
      <WriteButton
        type="button"
        variant={UIVariant.PRIMARY}
        size={UISize.MEDIUM}
        isWrite={isWriteAction(primaryAction)}
        isNew={isNewRecordAction(primaryAction)}
        onClick={primaryAction.onClick}
      >
        {primaryAction.label}
      </WriteButton>
    );
  // The tab asked for while the panel had unsaved changes, and what lets the answer through.
  const [askedTab, setAskedTab] = useState<string | null>(null);
  const [releases] = useState(() => new Set<() => void>());
  const registerRelease = useCallback<RegisterRelease>(
    (release) => {
      releases.add(release);
      return () => {
        releases.delete(release);
      };
    },
    [releases]
  );
  const openTab = useOpenTab()?.id;
  const canSave = useCanSaveUnsavedWork(openTab);
  const leavePanel = (id: string): void => {
    setAskedTab(null);
    for (const release of releases) release();
    tabs?.onChange(id);
  };
  const isPanel = panel !== undefined;
  // What is typed shows itself in the box; a filter behind "Süz", or one the page was opened with, does not.
  const isNarrowedUnseen =
    isFiltered &&
    onClearFilter !== undefined &&
    !isEmpty &&
    (search === undefined || search.value === "");
  const emptyContent =
    isFiltered && onClearFilter !== undefined ? (
      <EmptyState
        title={words.filteredEmpty}
        action={
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            onClick={onClearFilter}
          >
            {words.clearFilter}
          </Button>
        }
      />
    ) : empty === undefined ? null : (
      <EmptyState
        title={empty.title}
        description={empty.description}
        action={
          empty.action === undefined ? undefined : (
            // The page keeps one primary (its "Yeni …"); the empty state's way on is secondary.
            <WriteButton
              type="button"
              variant={UIVariant.SECONDARY}
              size={UISize.MEDIUM}
              isWrite={isWriteAction(empty.action)}
              onClick={empty.action.onClick}
            >
              {empty.action.label}
            </WriteButton>
          )
        }
      />
    );
  return (
    <section className="hd-tpl hd-tpl--list" data-testid={testId}>
      {isInShell && primary !== null && <ShellBar actions={primary} />}
      <TemplateHeader
        title={title}
        subtitle={subtitle}
        actions={
          actions === undefined &&
          (isInShell || primary === null) ? undefined : (
            <>
              {actions}
              {!isInShell && primary}
            </>
          )
        }
      />
      <div className="hd-list__toolbar">
        {tabs !== undefined && (
          <StatusTabs
            ariaLabel={words.tabs}
            items={tabItems}
            activeId={tabs.activeId}
            onChange={(id) => {
              if (!isPanel) tabs.onChange(id);
              else if (id === tabs.activeId) return;
              else if (hasUnsavedWorkIn(openTab ?? null)) setAskedTab(id);
              else tabs.onChange(id);
            }}
            controls={listId}
          />
        )}
        {!isPanel && (
          <div className="hd-list__find">
            {isNarrowedUnseen && (
              <Button
                type="button"
                variant={UIVariant.GHOST}
                size={UISize.MEDIUM}
                className="hd-list__clear"
                onClick={onClearFilter}
              >
                {words.clearFilter}
              </Button>
            )}
            {search !== undefined && (
              <div className="hd-list__search">
                <label htmlFor={searchId} className="hd-visually-hidden">
                  {search.placeholder}
                </label>
                <Input
                  id={searchId}
                  type="search"
                  value={search.value}
                  placeholder={search.placeholder}
                  prefix={<Search aria-hidden="true" />}
                  onChange={(event) => search.onChange(event.target.value)}
                />
              </div>
            )}
            {hasTools && (
              <div className="hd-list__tools">
                {onOpenFilter !== undefined && (
                  <Button
                    type="button"
                    variant={UIVariant.SECONDARY}
                    size={UISize.MEDIUM}
                    startIcon={<Funnel aria-hidden="true" />}
                    onClick={onOpenFilter}
                  >
                    {words.filter}
                  </Button>
                )}
                {visibleActions.map((item) => (
                  <WriteButton
                    type="button"
                    key={item.id}
                    isWrite={false}
                    variant={UIVariant.SECONDARY}
                    size={UISize.MEDIUM}
                    disabled={item.isDisabled}
                    // The button waits for the promise; what it answers is nobody's here.
                    onClick={item.onSelect as () => void | Promise<void>}
                  >
                    {item.label}
                  </WriteButton>
                ))}
                {menuActions.length > 0 && (
                  <Menu
                    label={words.more}
                    align="end"
                    items={menuActions.map((item) => ({
                      ...item,
                      isDisabled: isWorking(item.id) || item.isDisabled,
                      onSelect: () => void start(item.id, item.onSelect),
                    }))}
                    trigger={
                      <IconButton
                        icon={
                          isMenuWorking ? (
                            <Spinner size="sm" label="" />
                          ) : (
                            <ThreeDots aria-hidden="true" />
                          )
                        }
                        label={words.more}
                        aria-busy={isMenuWorking}
                        variant="secondary"
                      />
                    }
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {isPanel ? (
        <div id={listId} className="hd-list__panel">
          <PanelLeaveContext.Provider value={registerRelease}>
            <PanelListsProvider>{panel}</PanelListsProvider>
          </PanelLeaveContext.Provider>
        </div>
      ) : (
        <>
          {/* 4.1: the list's card (table, footer line, empty state, loading, error); ui's table drops
              its own frame inside it (`data-ui-flush`). */}
          <div id={listId} className="hd-list__body" data-ui-flush="">
            <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
              {/* 4.1.2: the body is the list's card; what is put in it draws flat (no card in a card). */}
              <CardScope>{isEmpty ? emptyContent : children}</CardScope>
            </PatternState>
            {footer !== undefined && !isEmpty && (
              <div className="hd-list__footer">
                <span>{footer.count}</span>
                {footer.hint !== undefined && <span>{footer.hint}</span>}
              </div>
            )}
          </div>
        </>
      )}
      {askedTab !== null && (
        <UnsavedQuestion
          onStay={() => setAskedTab(null)}
          onLeave={() => leavePanel(askedTab)}
          onSave={
            canSave
              ? () => {
                  // Closed first: the field a refused save goes to takes the focus.
                  flushSync(() => setAskedTab(null));
                  void saveUnsavedWork(openTab ?? null).then((isSaved) => {
                    if (isSaved) leavePanel(askedTab);
                  });
                }
              : undefined
          }
        />
      )}
    </section>
  );
};

export type { ListAction, ListMoreAction, ListPageProps };
export { ListPage };
