import { NextStepBar, RecordHeader, Tabs } from "@handijitcom/ui";
import type {
  MenuItem,
  NextStep,
  RecordStage,
  StatusTone,
} from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

import { PatternState } from "../patterns/pattern-state";
import { useAppKit } from "../provider/app-kit-provider";
import { ShellBar } from "../shell/shell-bar";

/** A tab of the record (2–7). */
type RecordTab = {
  id: string;
  label: string;
  /** A count beside the name (lines, photos). */
  count?: number;
  content: ReactNode;
};

type RecordPageProps = {
  /** The record in human words ("34 ABC 123"), never a database id. */
  title: string;
  status?: { label: string; tone: StatusTone };
  /** One line of facts ("Renault Clio 2019 · 84.500 km · Ahmet Kara, 0532 412 18 90"). */
  meta?: ReactNode;
  /** The record's stages and the current one (the stage bar). */
  stages?: readonly RecordStage[];
  currentStageId?: string;
  /** The way back to the list: its name ("İş emirleri"), in the top bar's crumb. */
  back?: { label: string; onClick: () => void };
  /** The record's reference after the list's name in the crumb ("IE-1042"); default `title`. */
  reference?: string;
  /** The one next step, decided by the record's state. */
  nextStep?: NextStep;
  /** One sentence under the actions: what the next step does. */
  nextStepHint?: string;
  /** Every other action, behind "Diğer işlemler"; delete last (it is drawn red). */
  actions?: readonly MenuItem[];
  tabs: readonly RecordTab[];
  /** The tab shown, when the program keeps it in its route. */
  activeTabId?: string;
  onTabChange?: (id: string) => void;
  /** The side summary at the right (amounts, dates): a third of the width. */
  side?: ReactNode;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  testId?: string;
};

/**
 * The record page (TASARIM §3, the approved canvas): the crumb back to its list in the top bar,
 * the record's head card (identity, state, facts, the next step with "Diğer işlemler", the stage
 * bars), the tabs, and the content with a side summary at the right. There is no separate edit
 * page: a section edits in place or opens a `RecordFormDialog`.
 */
const RecordPage = ({
  title,
  status,
  meta,
  stages,
  currentStageId,
  back,
  reference,
  nextStep,
  nextStepHint,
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
  return (
    <section className="hd-tpl hd-tpl--record" data-testid={testId}>
      {back !== undefined && (
        <ShellBar crumb={{ back, current: reference ?? title }} />
      )}
      <PatternState isLoading={isLoading} error={error} onRetry={onRetry}>
        <RecordHeader
          title={title}
          status={status}
          meta={meta}
          stages={stages}
          currentStageId={currentStageId}
          isSticky={false}
          actions={
            <NextStepBar
              step={nextStep}
              actions={actions}
              moreLabel={words.moreActions}
              hint={nextStepHint}
            />
          }
        />
        <Tabs
          ariaLabel={words.tabs}
          size="lg"
          items={tabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            count: tab.count,
            content: (
              <div
                className="hd-record__layout"
                data-has-side={side === undefined ? undefined : ""}
              >
                <div className="hd-record__main">{tab.content}</div>
                {side !== undefined && (
                  <aside className="hd-record__side">{side}</aside>
                )}
              </div>
            ),
          }))}
          activeId={activeTabId}
          onChange={onTabChange}
        />
      </PatternState>
    </section>
  );
};

export type { RecordPageProps, RecordTab };
export { RecordPage };
