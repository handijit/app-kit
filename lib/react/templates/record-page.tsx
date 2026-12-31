import { NextStepBar, RecordHeader, Spinner, Tabs } from "@handijitcom/ui";
import type {
  MenuItem,
  NextStep,
  RecordStage,
  StatusTone,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { CardScope, ContentCard } from "../layout/content-card";
import { withWholeAmounts } from "../layout/whole-amounts";
import { PatternState } from "../patterns/pattern-state";
import { useCloseTab } from "../navigation/tabbed-navigation";
import { usePageTabTitle } from "../navigation/use-tab-state";
import { useAppKit } from "../provider/app-kit-provider";
import { useWriteLock } from "../read-only/write-lock";
import { isNewRecordAction, NEW_RECORD_ATTRIBUTE } from "../keymap/new-record";
import { ShellBar } from "../shell/shell-bar";
import { useWorking } from "../working/use-working";
import { TabDraftContext, useTabLeave } from "../unsaved-work/leave-question";

/**
 * An action of the record (7.3): `isWrite` greys it with the reason while the program is
 * read-only; a destructive one is greyed without it.
 */
type RecordAction = Omit<MenuItem, "onSelect"> & {
  isWrite?: boolean;
  /** 8.25.1: one that answers a promise is greyed until then; a rejection is said in a notice. */
  onSelect: () => void | Promise<void>;
};

/** The record's next step (7.3): `isWrite` greys it with the reason while the program is read-only. */
type RecordNextStep = Omit<NextStep, "onClick"> & {
  /**
   * 8.25.1: when it answers a promise the button is at work until then: it takes no second press,
   * and a rejection is said in a notice.
   */
  onClick: () => void | Promise<void>;
  isWrite?: boolean;
  /** 8.19: whether Ctrl+N presses it. Default: a label that begins with "Yeni". */
  isNew?: boolean;
};

/** A tab of the record (2–7). */
type RecordTab = {
  id: string;
  label: string;
  /** A count beside the name (lines, photos). */
  count?: number;
  content: ReactNode;
  /**
   * 4.1: the tab's content sits in one card (`"card"`, the default). `"cards"` when the
   * content brings its own cards (`ContentCard`, `TableCard`), laid out one rhythm apart.
   */
  frame?: "card" | "cards";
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
  /**
   * 8.21: `beside` draws the stages as one thin line at the right under the actions, for a record
   * of few stages; default `below`, bars across the head card.
   */
  stagesAt?: "below" | "beside";
  /**
   * The way to the list: its name ("İş emirleri"), in the top bar's crumb. It opens that list,
   * not the screen before: with every reference a link a record is reached from anywhere,
   * and "Müşteriler" that goes back to an order says one thing and does another (4.2).
   */
  back?: { label: string; onClick: () => void };
  /** The record's reference after the list's name in the crumb ("IE-1042"); default `title`. */
  reference?: string;
  /** The one next step, decided by the record's state. */
  nextStep?: RecordNextStep;
  /** One sentence under the actions: what the next step does. */
  nextStepHint?: string;
  /**
   * Every other action, behind "Diğer işlemler"; delete last (it is drawn red). A print action
   * ("Yazdır", "… yazdır", "PDF") stands visible beside the next step instead.
   */
  actions?: readonly RecordAction[];
  /** One or two actions used most often after the next step, visible beside it. */
  secondaryActions?: readonly RecordAction[];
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
 * page: a section edits in place or opens a `RecordFormDialog`. 4.1, the order rules: a
 * tab's content sits in a card, one rhythm between the head card, the tabs and the content, and
 * print stands visible beside the next step (TASARIM §6).
 */
const RecordPage = ({
  title,
  status,
  meta,
  stages,
  currentStageId,
  stagesAt,
  back,
  reference,
  nextStep,
  nextStepHint,
  actions = [],
  secondaryActions,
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
  const lock = useWriteLock();
  usePageTabTitle(isLoading ? null : title);
  const closeTab = useCloseTab();
  const { isWorking, start } = useWorking();
  const drawAction = (action: RecordAction): MenuItem => ({
    ...lock(action),
    ...(isWorking(`action:${action.id}`)
      ? { isDisabled: true, icon: <Spinner size="sm" label="" /> }
      : {}),
    onSelect: () => void start(`action:${action.id}`, action.onSelect),
  });
  const drawStep = (step: RecordNextStep): NextStep => ({
    ...lock(step),
    isLoading: isWorking("step") || step.isLoading,
    onClick: () => void start("step", step.onClick),
  });
  // The page keeps the tab itself when the program does not: a change may have to be asked about.
  const [ownTabId, setOwnTabId] = useState<string | undefined>(undefined);
  const leave = useTabLeave((id) => {
    setOwnTabId(id);
    onTabChange?.(id);
  });
  const shownTabId = activeTabId ?? ownTabId ?? tabs[0]?.id;
  const layoutOf = (tab: RecordTab): ReactElement => (
    <div
      className="hd-record__layout"
      data-has-side={side === undefined ? undefined : ""}
    >
      <div className="hd-record__main">
        {tab.content === null ||
        tab.content === undefined ||
        tab.frame === "cards" ? (
          tab.content
        ) : (
          <ContentCard>{tab.content}</ContentCard>
        )}
      </div>
      {side !== undefined && (
        <aside className="hd-record__side">
          <CardScope>{side}</CardScope>
        </aside>
      )}
    </div>
  );
  return (
    <section
      className="hd-tpl hd-tpl--record"
      data-testid={testId}
      {...(nextStep !== undefined && isNewRecordAction(nextStep)
        ? { [NEW_RECORD_ATTRIBUTE]: nextStep.label }
        : {})}
    >
      {back !== undefined && (
        <ShellBar crumb={{ back, current: reference ?? title }} />
      )}
      <PatternState
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        onClose={closeTab}
      >
        <RecordHeader
          className="hd-record__head"
          title={withWholeAmounts(title)}
          status={status}
          meta={typeof meta === "string" ? withWholeAmounts(meta) : meta}
          stages={stages}
          currentStageId={currentStageId}
          stagesAt={stagesAt}
          isSticky={false}
          actions={
            <NextStepBar
              step={nextStep === undefined ? undefined : drawStep(nextStep)}
              actions={actions.map(drawAction)}
              {...(secondaryActions === undefined
                ? {}
                : { secondary: secondaryActions.map(drawAction) })}
              moreLabel={words.moreActions}
              hint={nextStepHint}
            />
          }
        />
        {tabs.length === 1 ? (
          // 4.1: one tab is nothing to choose between (TASARIM §3: 2–7); its content alone.
          layoutOf(tabs[0] as RecordTab)
        ) : (
          <TabDraftContext.Provider value={leave.register}>
            <Tabs
              className="hd-record__tabs"
              ariaLabel={words.tabs}
              size="lg"
              items={tabs.map((tab) => ({
                id: tab.id,
                label: tab.label,
                count: tab.count,
                content: layoutOf(tab),
              }))}
              activeId={shownTabId}
              // The tab on view pressed again goes nowhere: nothing is dropped, so nothing is asked.
              onChange={(id) => {
                if (id !== shownTabId) leave.change(id);
              }}
            />
          </TabDraftContext.Provider>
        )}
      </PatternState>
      {leave.question}
    </section>
  );
};

export type { RecordAction, RecordNextStep, RecordPageProps, RecordTab };
export { RecordPage };
