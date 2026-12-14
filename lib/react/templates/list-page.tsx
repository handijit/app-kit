import {
  Button,
  EmptyState,
  IconButton,
  Input,
  Menu,
  StatusTabs,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { MenuItem, StatusTabItem } from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";
import { Funnel, Search, ThreeDots } from "react-bootstrap-icons";

import { PatternState } from "../patterns/pattern-state";
import { useAppKit } from "../provider/app-kit-provider";
import { TemplateHeader } from "./template-header";

/** An action with its label. */
type ListAction = { label: string; onClick: () => void };

type ListPageProps = {
  /** The record kind in the plural ("İş emirleri"). */
  title: string;
  subtitle?: ReactNode;
  /** "Yeni …": the page's one primary, at the title's right. */
  primaryAction?: ListAction;
  /** 2–6 counted status tabs, the last one "Tümü" (TASARIM §3). */
  tabs?: {
    items: readonly StatusTabItem[];
    activeId: string;
    onChange: (id: string) => void;
  };
  /** The search box, in the same place on every list: under the tabs, at the left. */
  search: {
    value: string;
    onChange: (value: string) => void;
    /** What can be searched: "Plaka, müşteri ya da telefon". */
    placeholder: string;
  };
  /** Opens the extra filters ("Süz"). */
  onOpenFilter?: () => void;
  /** The ⋯ menu ("Silinenleri göster", export). */
  moreActions?: readonly MenuItem[];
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
  const listId = useId();
  const searchId = useId();
  const emptyContent =
    isFiltered && onClearFilter !== undefined ? (
      <EmptyState
        title={words.filteredEmpty}
        action={
          <Button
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
            <Button
              variant={UIVariant.SECONDARY}
              size={UISize.MEDIUM}
              onClick={empty.action.onClick}
            >
              {empty.action.label}
            </Button>
          )
        }
      />
    );
  return (
    <section className="hd-tpl hd-tpl--list" data-testid={testId}>
      <TemplateHeader
        title={title}
        subtitle={subtitle}
        actions={
          primaryAction === undefined ? undefined : (
            <Button
              variant={UIVariant.PRIMARY}
              size={UISize.MEDIUM}
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
            </Button>
          )
        }
      />
      {tabs !== undefined && (
        <StatusTabs
          ariaLabel={words.tabs}
          items={tabs.items}
          activeId={tabs.activeId}
          onChange={tabs.onChange}
          controls={listId}
        />
      )}
      <div className="hd-list__toolbar">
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
        <div className="hd-list__tools">
          {onOpenFilter !== undefined && (
            <Button
              variant={UIVariant.SECONDARY}
              size={UISize.MEDIUM}
              startIcon={<Funnel aria-hidden="true" />}
              onClick={onOpenFilter}
            >
              {words.filter}
            </Button>
          )}
          {moreActions.length > 0 && (
            <Menu
              label={words.more}
              align="end"
              items={[...moreActions]}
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
      </div>
      <div id={listId} className="hd-list__body">
        <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
          {isEmpty ? emptyContent : children}
        </PatternState>
      </div>
    </section>
  );
};

export type { ListAction, ListPageProps };
export { ListPage };
