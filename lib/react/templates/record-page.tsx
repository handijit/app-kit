import {
  Button,
  NextStepBar,
  RecordHeader,
  Tabs,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type {
  MenuItem,
  NextStep,
  RecordStage,
  StatusTone,
} from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";
import { ChevronLeft } from "react-bootstrap-icons";

import { PatternState } from "../patterns/pattern-state";
import { useShellTrail } from "../shell/shell-trail";
import { useAppKit } from "../provider/app-kit-provider";

/** A tab of the record (2–7, the first one "Özet"). */
type RecordTab = {
  id: string;
  label: string;
  /** A count beside the name (lines, photos). */
  count?: number;
  content: ReactNode;
};

type RecordPageProps = {
  /** The record in human words ("34 ABC 123 · Ahmet Yılmaz"), never a database id. */
  title: string;
  status?: { label: string; tone: StatusTone };
  /** One line of facts. */
  meta?: ReactNode;
  /** The record's stages and the current one (the stage bar). */
  stages?: readonly RecordStage[];
  currentStageId?: string;
  /** The way back to the list: its name ("İş emirleri"). */
  back?: { label: string; onClick: () => void };
  /** The one next step, decided by the record's state. */
  nextStep?: NextStep;
  /** Every other action, in ⋯; delete last (it is drawn red). */
  actions?: readonly MenuItem[];
  tabs: readonly RecordTab[];
  /** The tab shown, when the program keeps it in its route. */
  activeTabId?: string;
  onTabChange?: (id: string) => void;
  /** The side summary at the right (customer, totals). */
  side?: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/**
 * The record page (TASARIM §3): one page per record. The sticky `RecordHeader` (identity, status,
 * one line, the stage bar) with the `NextStepBar` at its right, the tabs under it and an optional
 * side summary. There is no separate edit page: a section edits in place or opens a `FormDialog`.
 */
const RecordPage = ({
  title,
  status,
  meta,
  stages,
  currentStageId,
  back,
  nextStep,
  actions = [],
  tabs,
  activeTabId,
  onTabChange,
  side,
  isLoading = false,
  error = null,
  onRetry,
  testId,
}: RecordPageProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.record;
  // The shell's title reads "<list> / <this record>" (TASARIM §2).
  useShellTrail(title);
  return (
    <section className="hd-tpl hd-tpl--record" data-testid={testId}>
      <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
        <RecordHeader
          // The shell's top bar is the page's h1; a template's title is a 2 (TASARIM §2).
          headingLevel={2}
          title={title}
          status={status}
          meta={meta}
          stages={stages}
          currentStageId={currentStageId}
          back={
            back === undefined ? undefined : (
              <Button
                variant={UIVariant.GHOST}
                size={UISize.SMALL}
                startIcon={<ChevronLeft aria-hidden="true" />}
                onClick={back.onClick}
              >
                {back.label}
              </Button>
            )
          }
          actions={
            <NextStepBar
              step={nextStep}
              actions={actions}
              moreLabel={words.moreActions}
            />
          }
        />
        <div
          className="hd-record__layout"
          data-has-side={side === undefined ? undefined : ""}
        >
          <div className="hd-record__main">
            <Tabs
              ariaLabel={words.tabs}
              items={tabs.map((tab) => ({
                id: tab.id,
                label: tab.label,
                count: tab.count,
                content: tab.content,
              }))}
              activeId={activeTabId}
              onChange={onTabChange}
            />
          </div>
          {side !== undefined && (
            <aside className="hd-record__side">{side}</aside>
          )}
        </div>
      </PatternState>
    </section>
  );
};

export type { RecordPageProps, RecordTab };
export { RecordPage };
