import {
  Button,
  EmptyState,
  IconButton,
  Input,
  Menu,
  splitActions,
  StatusTabs,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { MenuItem, StatusTabItem } from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";
import { Funnel, Search, ThreeDots } from "react-bootstrap-icons";

import { CardScope } from "../layout/content-card";
import { PatternState } from "../patterns/pattern-state";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { useAppKit } from "../provider/app-kit-provider";
import { WriteButton } from "../read-only/write-button";
import { isWriteAction, useWriteLock } from "../read-only/write-lock";
import { TemplateHeader } from "./template-header";

/** An action with its label. */
type ListAction = {
  label: string;
  onClick: () => void;
  /**
   * 7.3: whether it writes; a write is greyed with the reason while the program is read-only.
   * Default true, but for a print action ("… yazdır", "PDF").
   */
  isWrite?: boolean;
};

type ListPageProps = {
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
   * while the list loads or has failed no count is drawn.
   */
  tabs?: {
    items: readonly StatusTabItem[];
    activeId: string;
    onChange: (id: string) => void;
  };
  /** The search box, in the same place on every list: beside the tabs, at the right. */
  search: {
    value: string;
    onChange: (value: string) => void;
    /** What can be searched: "Plaka, müşteri ya da telefon". */
    placeholder: string;
  };
  /** Opens the extra filters ("Süz"). */
  onOpenFilter?: () => void;
  /**
   * The ⋯ menu ("Silinenleri göster", export). A print action ("… yazdır", "PDF") stands beside
   * it as a visible button instead (ui's `isPrintAction`). One marked `isWrite`, and a destructive
   * one, is greyed with the reason while the program is read-only.
   */
  moreActions?: readonly (MenuItem & { isWrite?: boolean })[];
  /** The table (ui's `DataTable`); a row click opens the record page. */
  children: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Nothing to show. */
  isEmpty?: boolean;
  /** The empty list says what is missing and offers its action (TASARIM §3). */
  empty: { title: string; description?: string; action?: ListAction };
  /** The search or a tab narrowed the list: an empty result offers "Süzgeci temizle". */
  isFiltered?: boolean;
  onClearFilter?: () => void;
  testId?: string;
};

/**
 * The list page (TASARIM §3): title and "Yeni …", counted status tabs, the search box under them
 * at the left with "Süz" and ⋯ at the right, the table, and an empty state that offers the next
 * action — or, after a filter, "Süzgeci temizle".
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
}: ListPageProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.list;
  const lock = useWriteLock();
  // 4.1: print is never only behind ⋯; it stands beside it as a button.
  const { visible: visibleActions, menu: menuActions } = splitActions(
    moreActions.map(lock)
  );
  // An empty box would still take the toolbar's gap after the search.
  const hasTools =
    onOpenFilter !== undefined ||
    visibleActions.length > 0 ||
    menuActions.length > 0;
  const listId = useId();
  const isInShell = useInShell();
  const searchId = useId();
  const primary =
    primaryAction === undefined ? null : (
      <WriteButton
        type="button"
        variant={UIVariant.PRIMARY}
        size={UISize.MEDIUM}
        isWrite={isWriteAction(primaryAction)}
        onClick={primaryAction.onClick}
      >
        {primaryAction.label}
      </WriteButton>
    );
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
    ) : (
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
            items={
              // 2.3: while the list loads or failed its counts are not known: no false "0".
              isLoading || error !== null
                ? tabs.items.map((item) => ({ ...item, count: null }))
                : tabs.items
            }
            activeId={tabs.activeId}
            onChange={tabs.onChange}
            controls={listId}
          />
        )}
        <div className="hd-list__find">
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
                <Button
                  type="button"
                  key={item.id}
                  variant={UIVariant.SECONDARY}
                  size={UISize.MEDIUM}
                  disabled={item.isDisabled}
                  onClick={item.onSelect}
                >
                  {item.label}
                </Button>
              ))}
              {menuActions.length > 0 && (
                <Menu
                  label={words.more}
                  align="end"
                  items={menuActions}
                  trigger={
                    <IconButton
                      icon={<ThreeDots aria-hidden="true" />}
                      label={words.more}
                      variant="secondary"
                    />
                  }
                />
              )}
            </div>
          )}
        </div>
      </div>
      {/*
        4.1: the body is always the list's card (the table with its footer line, the empty
        state, loading and error); ui's table drops its own frame inside it (`data-ui-flush`).
      */}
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
    </section>
  );
};

export type { ListAction, ListPageProps };
export { ListPage };
