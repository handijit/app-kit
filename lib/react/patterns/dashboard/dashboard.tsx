import type { KeyBinding } from "@handijitcom/app-kit";
import { IconButton } from "@handijitcom/ui";
import { useId, useRef } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";
import { ArrowRepeat } from "react-bootstrap-icons";

import { useShortcuts } from "../../keymap/use-shortcuts";
import { useAppKit } from "../../provider/app-kit-provider";
import { PatternState } from "../pattern-state";
import type { EmptyContent } from "../pattern-state";

/** A box of the dashboard: a figure, a short list, a chart, the day's work. */
type DashboardTile = {
  id: string;
  title: string;
  /** How many of the dashboard's columns it spans. Default 1. */
  span?: 1 | 2 | 3 | 4;
  /** The box's content once its data is there. */
  render: () => ReactNode;
  /** The box's own states: each box loads, fails and is empty on its own. */
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  empty?: EmptyContent;
  /** Enter on the box (or its title link): the list behind the figure. */
  onOpen?: () => void;
  /** A small action in the box's corner. */
  action?: ReactNode;
};

type DashboardProps = {
  /** The dashboard's accessible name; default "Pano". */
  label?: string;
  tiles: readonly DashboardTile[];
  /** Columns of the widest layout (it narrows with the window). Default 4. */
  columns?: 2 | 3 | 4;
  /** "Yenile" (F5): reads every box again. */
  onRefresh?: () => void;
  /** The dashboard's own states: before the program knows which boxes to show. */
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: EmptyContent;
  testId?: string;
};

const TILE_CLASSES = {
  1: "hd-dashboard__tile hd-dashboard__tile--span-1",
  2: "hd-dashboard__tile hd-dashboard__tile--span-2",
  3: "hd-dashboard__tile hd-dashboard__tile--span-3",
  4: "hd-dashboard__tile hd-dashboard__tile--span-4",
} as const;

/** The dashboard's keys. */
const DASHBOARD_KEYS: readonly KeyBinding[] = [
  {
    id: "dashboard.move",
    shortcut: "ArrowRight",
    label: "Sonraki kutu (oklar)",
    group: "Pano",
    scope: "dashboard",
  },
  {
    id: "dashboard.open",
    shortcut: "Enter",
    label: "Kutunun listesini aç",
    group: "Pano",
    scope: "dashboard",
  },
  {
    id: "dashboard.refresh",
    shortcut: "F5",
    label: "Yenile",
    group: "Pano",
    scope: "dashboard",
  },
];

/**
 * The `pano` pattern: boxes in a grid that narrows with the window, each with its own four states
 * (one slow report does not hold the others back). The arrows move between boxes, Enter opens the
 * list behind one, F5 reads them all again. Box data is `report`'s; the layout is this.
 */
const Dashboard = ({
  label,
  tiles,
  columns = 4,
  onRefresh,
  isLoading = false,
  error = null,
  onRetry,
  empty,
  testId,
}: DashboardProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.dashboard;
  const gridRef = useRef<HTMLDivElement>(null);
  const base = useId();
  const onShortcut = useShortcuts([
    {
      shortcut: "F5",
      run: () => onRefresh?.(),
      isEnabled: onRefresh !== undefined,
    },
  ]);

  const onTileKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    index: number,
    tile: DashboardTile
  ): void => {
    if (event.target !== event.currentTarget) return;
    const boxes = [
      ...(gridRef.current as HTMLDivElement).querySelectorAll<HTMLElement>(
        ".hd-dashboard__tile"
      ),
    ];
    const perRow = Math.max(
      1,
      boxes.filter(
        (box) => box.offsetTop === (boxes[0] as HTMLElement).offsetTop
      ).length
    );
    const targets: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      ArrowDown: index + perRow,
      ArrowUp: index - perRow,
      Home: 0,
      End: boxes.length - 1,
    };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      boxes[Math.max(0, Math.min(target, boxes.length - 1))]?.focus();
      return;
    }
    if (event.key === "Enter" && tile.onOpen !== undefined) {
      event.preventDefault();
      tile.onOpen();
    }
  };

  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={tiles.length === 0}
      empty={empty}
    >
      <section
        className="hd-dashboard"
        aria-label={label ?? words.label}
        data-testid={testId}
      >
        {onRefresh !== undefined && (
          <div className="hd-dashboard__bar">
            <IconButton
              icon={<ArrowRepeat aria-hidden="true" />}
              label={`${words.refresh} (F5)`}
              size="sm"
              onClick={onRefresh}
            />
          </div>
        )}
        <div
          ref={gridRef}
          className={`hd-dashboard__grid hd-dashboard__grid--${columns}`}
          onKeyDown={onShortcut}
        >
          {tiles.map((tile, index) => (
            <article
              key={tile.id}
              className={TILE_CLASSES[tile.span ?? 1]}
              aria-labelledby={`${base}-${String(index)}`}
              // Each box is a stop of the arrow keys; Tab goes through the boxes too.
              tabIndex={0}
              aria-busy={tile.isLoading === true || undefined}
              onKeyDown={(event) => {
                onTileKeyDown(event, index, tile);
              }}
            >
              <header className="hd-dashboard__tile-header">
                <h3
                  id={`${base}-${String(index)}`}
                  className="hd-dashboard__tile-title"
                >
                  {tile.onOpen === undefined ? (
                    tile.title
                  ) : (
                    <button
                      type="button"
                      className="hd-dashboard__open"
                      tabIndex={-1}
                      onClick={tile.onOpen}
                    >
                      {tile.title}
                    </button>
                  )}
                </h3>
                {tile.action}
              </header>
              <PatternState
                isLoading={tile.isLoading}
                error={tile.error}
                onRetry={tile.onRetry}
                isEmpty={tile.isEmpty}
                empty={tile.empty}
                skeletonRows={3}
              >
                {tile.render()}
              </PatternState>
            </article>
          ))}
        </div>
      </section>
    </PatternState>
  );
};

export type { DashboardProps, DashboardTile };
export { Dashboard, DASHBOARD_KEYS };
