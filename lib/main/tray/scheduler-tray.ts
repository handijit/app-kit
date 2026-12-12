import { createFormat, DEFAULT_LABELS } from "@handijitcom/app-kit";
import type { AppKitLabels } from "@handijitcom/app-kit";

import type { JobStatus, Scheduler } from "../scheduler/scheduler";

/** A tray menu item: the part of Electron's `MenuItemConstructorOptions` this binding writes. */
type TrayMenuItem = {
  id?: string;
  label?: string;
  type?: "normal" | "separator" | "submenu";
  enabled?: boolean;
  toolTip?: string;
  click?: () => void;
  submenu?: TrayMenuItem[];
};

/** The tray the scheduler shows itself in: `createTray` of `@handijitcom/electron/main`. */
type SchedulerTray = {
  setItems: (items: readonly TrayMenuItem[]) => void;
  setTooltip: (tooltip: string) => void;
  isDestroyed?: () => boolean;
};

type SchedulerTrayOptions = {
  scheduler: Scheduler;
  tray: SchedulerTray;
  /** The program's name, at the head of the tooltip. */
  programName: string;
  /** The words (default `DEFAULT_LABELS.scheduler`). */
  labels?: AppKitLabels["scheduler"];
  /** Writes an instant (epoch ms): default the time of day, or the day and time, in Istanbul. */
  formatTime?: (time: number) => string;
  /** The program's own items, after the jobs. */
  items?: readonly TrayMenuItem[];
};

const defaultFormat = createFormat();

/** A job's line in the tray: its label and how its last run went. */
const jobLine = (
  status: JobStatus,
  words: AppKitLabels["scheduler"],
  formatTime: (time: number) => string
): string => {
  let state: string;
  if (status.isRunning) state = words.running;
  else if (!status.isEnabled) state = words.disabled;
  else if (status.lastRunAt === null) state = words.never;
  else if (status.lastResult === "failed")
    state = words.lastFailed(formatTime(status.lastRunAt));
  else state = words.lastOk(formatTime(status.lastRunAt));
  return `${status.label} — ${state}`;
};

/** The tray's items for the scheduler's jobs: a heading, a submenu per job with "run now". */
const schedulerTrayItems = (
  scheduler: Scheduler,
  words: AppKitLabels["scheduler"] = DEFAULT_LABELS.scheduler,
  formatTime: (time: number) => string = (time) =>
    defaultFormat.formatDateTime(time)
): TrayMenuItem[] => {
  const statuses = scheduler.statuses();
  if (statuses.length === 0) return [];
  return [
    { id: "scheduler:heading", label: words.trayHeading, enabled: false },
    ...statuses.map((status): TrayMenuItem => ({
      id: `scheduler:${status.id}`,
      label: jobLine(status, words, formatTime),
      type: "submenu",
      submenu: [
        {
          id: `scheduler:${status.id}:run`,
          label: words.runNow,
          enabled: !status.isRunning && status.isEnabled,
          click: () => {
            void scheduler.runNow(status.id).catch(() => undefined);
          },
        },
        ...(status.lastResult === "failed" && status.lastError !== null
          ? [{ label: status.lastError, enabled: false }]
          : []),
      ],
    })),
  ];
};

/**
 * Shows the scheduler in the system tray and keeps it current: a line per job with its last run
 * and "run now", and a tooltip that says what keeps running while the window is closed (REFERANS
 * rule 9: the program stays open in the tray). Answers the function that stops the binding.
 */
const bindSchedulerTray = ({
  scheduler,
  tray,
  programName,
  labels = DEFAULT_LABELS.scheduler,
  formatTime,
  items = [],
}: SchedulerTrayOptions): (() => void) => {
  const update = (): void => {
    if (tray.isDestroyed?.() === true) return;
    const jobItems = schedulerTrayItems(scheduler, labels, formatTime);
    tray.setItems(
      items.length === 0 || jobItems.length === 0
        ? [...jobItems, ...items]
        : [...jobItems, { type: "separator" }, ...items]
    );
    const statuses = scheduler.statuses();
    const running = statuses.find((status) => status.isRunning);
    tray.setTooltip(
      running === undefined
        ? labels.tooltip(
            programName,
            statuses.filter((status) => status.isEnabled).length
          )
        : labels.tooltipRunning(programName, running.label)
    );
  };
  update();
  return scheduler.subscribe(update);
};

export type { SchedulerTray, SchedulerTrayOptions, TrayMenuItem };
export { bindSchedulerTray, schedulerTrayItems };
