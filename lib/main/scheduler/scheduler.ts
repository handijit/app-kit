import { DEFAULT_TIME_ZONE } from "@handijitcom/app-kit";

import { checkSchedule, nextOccurrence, occurrencesBetween } from "./schedule";
import type { JobSchedule } from "./schedule";

/** Why a job runs now. */
type RunReason =
  /** Its time came while the program was open. */
  | "schedule"
  /** Its time came while the program was closed (or the computer asleep): made up once. */
  | "catch-up"
  /** The program asked for it at start (`runAtStart`). */
  | "start"
  /** Someone asked for it ("Şimdi çalıştır"). */
  | "manual";

/** What a job's run is told. */
type JobContext = {
  reason: RunReason;
  /**
   * The last run that finished well (epoch ms), null on the first. A job that makes something per
   * day (the reminders of the days the program was closed) makes it from here up to now.
   */
  since: number | null;
  /** How many of its times passed since `since`: more than one only when runs were missed. */
  missed: number;
  /** Aborted when the scheduler stops (the quit) or the run takes longer than `timeoutMs`. */
  signal: AbortSignal;
};

/** A job the program, an engine or a package registers. */
type Job = {
  /** Unique; the key its last run is kept under. `connect:periodic:<task>`, `backup:nightly`. */
  id: string;
  /** What the tray and the settings call it ("Gece yedeği", "Kur çekme"). */
  label: string;
  schedule: JobSchedule;
  /** The work. Answers when done; a throw (or a rejection) is a failed run. */
  run: (context: JobContext) => unknown;
  /**
   * Runs once as soon as the scheduler starts, whatever the schedule (an expiry scan at every
   * start; pending payment links checked at once). Default false.
   */
  runAtStart?: boolean;
  /**
   * Whether the times that passed while the program was closed are made up once at start
   * (`reason: "catch-up"`, with `missed` and `since`). Default true; false skips to the next time.
   */
  catchUp?: boolean;
  /** How long a run may take before its signal aborts and it counts as failed. Default 10 minutes. */
  timeoutMs?: number;
  /** Whether the job may run now (a connector that is not set up, a read-only program). Default always. */
  isEnabled?: () => boolean;
};

/** How a job stands, for the tray and a settings screen. */
type JobStatus = {
  id: string;
  label: string;
  schedule: JobSchedule;
  isRunning: boolean;
  isEnabled: boolean;
  /** The last run's start, finished well or not (epoch ms). */
  lastRunAt: number | null;
  lastResult: "ok" | "failed" | null;
  /** The last failure's sentence, for the user. */
  lastError: string | null;
  /** When it runs next (epoch ms); null while it runs or is disabled, or before `start`. */
  nextRunAt: number | null;
};

/** What the scheduler keeps of a job between two starts of the program. */
type StoredJob = {
  /** The data contract's instant text. */
  lastRunAt: string | null;
  lastOkAt: string | null;
  lastResult: "ok" | "failed" | null;
  lastError: string | null;
};

/** Where the scheduler keeps its jobs' last runs: a JSON file in `userData`, a settings store. */
type SchedulerStore = {
  load: () => Record<string, StoredJob> | Promise<Record<string, StoredJob>>;
  save: (jobs: Record<string, StoredJob>) => unknown;
};

type SchedulerOptions = {
  store: SchedulerStore;
  /** The company's IANA time zone, for daily times and the change of day. */
  timeZone?: string;
  /** The clock (epoch ms). */
  now?: () => number;
  /**
   * The longest wait between two looks at the clock. A computer that slept, or a clock that was
   * set, is noticed within it. Default 60 000 ms.
   */
  maxWaitMs?: number;
  /** A failed run that is retried before its next time: this long after the failure. Default 5 minutes. */
  retryMs?: number;
  /** How many jobs run at once. Default 1: the data process writes in order anyway. */
  concurrency?: number;
  /** The sentence kept for a failure (`userMessageOf` of a program's options). Default: the error's message. */
  messageOf?: (cause: unknown) => string;
  /** A failed run, for the log. */
  onError?: (job: Job, cause: unknown) => void;
};

type Scheduler = {
  /** Adds a job; answers the function that removes it. Another job with the same id is an error. */
  register: (job: Job) => () => void;
  /** Reads the last runs, makes up the missed ones and starts the clock. */
  start: () => Promise<void>;
  /** Stops the clock, aborts the runs in progress and waits for them (the quit's `stop`). */
  stop: () => Promise<void>;
  /** Runs a job now, unless it is running; answers when it is done. */
  runNow: (id: string) => Promise<void>;
  statuses: () => JobStatus[];
  /** Called after every change of a status. */
  subscribe: (listener: () => void) => () => void;
};

const DEFAULT_TIMEOUT_MS = 10 * 60_000;

type Entry = {
  job: Job;
  stored: StoredJob;
  /** Added before `start` or at it, with `runAtStart`: runs at once. */
  startPending: boolean;
  /** When the job came under the clock: the base of a job that never ran. */
  since: number;
  running: Promise<void> | null;
  controller: AbortController | null;
};

const EMPTY: StoredJob = {
  lastRunAt: null,
  lastOkAt: null,
  lastResult: null,
  lastError: null,
};

/** A stored time in epoch ms; null for none, and for a text that is no time (a damaged store). */
const ms = (text: string | null): number | null => {
  const time = text === null ? Number.NaN : Date.parse(text);
  return Number.isFinite(time) ? time : null;
};

const errorText = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

/**
 * The program's clock for work that runs while it is open (catalog Ç27): `connect`'s periodic
 * tasks, reminders, e-document polling, scheduled reports and backups register here. Jobs run
 * every few minutes, at a time of day or at the change of day, in the company's time zone; each
 * job's last run is kept in `store`, so the times that passed while the program was closed (or
 * the computer slept) are made up once at start, with how many were missed. A job never runs
 * twice at once; a failed run is retried after `retryMs`; `stop` aborts what runs, for a clean
 * quit. The program stays open in the system tray while its window is closed
 * (`bindSchedulerTray`), so the clock keeps going.
 */
const createScheduler = ({
  store,
  timeZone = DEFAULT_TIME_ZONE,
  now = () => Date.now(),
  maxWaitMs = 60_000,
  retryMs = 5 * 60_000,
  concurrency = 1,
  messageOf = errorText,
  onError,
}: SchedulerOptions): Scheduler => {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let stored: Record<string, StoredJob> = {};
  let state: "idle" | "running" | "stopped" = "idle";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let active = 0;

  const emit = (): void => {
    for (const listener of listeners) listener();
  };

  const isEnabled = (entry: Entry): boolean => entry.job.isEnabled?.() ?? true;

  /** When an idle, enabled job is due (epoch ms). */
  const dueAt = (entry: Entry): number => {
    if (entry.startPending) return entry.since;
    const { job } = entry;
    const lastOk = ms(entry.stored.lastOkAt);
    let due: number;
    if (lastOk === null)
      due =
        job.schedule.kind === "every"
          ? entry.since
          : nextOccurrence(job.schedule, entry.since, timeZone);
    else if (job.catchUp === false)
      due = nextOccurrence(
        job.schedule,
        Math.max(lastOk, entry.since),
        timeZone
      );
    else due = nextOccurrence(job.schedule, lastOk, timeZone);
    const lastRun = ms(entry.stored.lastRunAt);
    if (entry.stored.lastResult === "failed" && lastRun !== null)
      due = Math.max(due, lastRun + retryMs);
    return due;
  };

  const reasonOf = (
    entry: Entry,
    at: number
  ): { reason: RunReason; missed: number } => {
    if (entry.startPending) {
      const lastOk = ms(entry.stored.lastOkAt);
      return {
        reason: "start",
        missed:
          lastOk === null
            ? 0
            : occurrencesBetween(entry.job.schedule, lastOk, at, timeZone)
                .length,
      };
    }
    const stored = ms(entry.stored.lastOkAt);
    // A job that does not catch up counts only the times since the program started.
    const lastOk =
      stored === null || entry.job.catchUp !== false
        ? stored
        : Math.max(stored, entry.since);
    const missed =
      lastOk === null
        ? 1
        : Math.max(
            1,
            occurrencesBetween(entry.job.schedule, lastOk, at, timeZone).length
          );
    return { reason: missed > 1 ? "catch-up" : "schedule", missed };
  };

  const persist = (): void => {
    // A store that throws at once (a sync file write) fails like one that rejects.
    try {
      void Promise.resolve(store.save({ ...stored })).catch(() => undefined);
    } catch {
      // Kept in memory; the next run's save tries again.
    }
  };

  const execute = (
    entry: Entry,
    reason: RunReason,
    missed: number
  ): Promise<void> => {
    const { job } = entry;
    const startedAt = now();
    const since = ms(entry.stored.lastOkAt);
    entry.startPending = false;
    const controller = new AbortController();
    entry.controller = controller;
    active += 1;
    const limit = job.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const run = (async () => {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(
            new Error(`"${job.label}" did not finish in ${String(limit)} ms`)
          );
        }, limit);
      });
      try {
        await Promise.race([
          Promise.resolve().then(() =>
            job.run({ reason, since, missed, signal: controller.signal })
          ),
          timedOut,
        ]);
        entry.stored = {
          lastRunAt: new Date(startedAt).toISOString(),
          lastOkAt: new Date(startedAt).toISOString(),
          lastResult: "ok",
          lastError: null,
        };
      } catch (cause) {
        entry.stored = {
          ...entry.stored,
          lastRunAt: new Date(startedAt).toISOString(),
          lastResult: "failed",
          lastError: messageOf(cause),
        };
        onError?.(job, cause);
      } finally {
        clearTimeout(timeout);
      }
    })().finally(() => {
      active -= 1;
      entry.running = null;
      entry.controller = null;
      if (entries.get(job.id) === entry) {
        stored[job.id] = entry.stored;
        persist();
      }
      emit();
      plan();
    });
    entry.running = run;
    emit();
    return run;
  };

  /** Runs what is due, as far as `concurrency` allows, and sets the clock for the next one. */
  const plan = (): void => {
    if (state !== "running") return;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const at = now();
    let next = Number.POSITIVE_INFINITY;
    for (const entry of entries.values()) {
      if (entry.running !== null || !isEnabled(entry)) continue;
      const due = dueAt(entry);
      if (due > at) next = Math.min(next, due);
      else if (active < concurrency) {
        const { reason, missed } = reasonOf(entry, at);
        void execute(entry, reason, missed);
      }
      // A due job over the concurrency waits for a run to end, which plans again.
    }
    const wait = Math.min(Math.max(next - at, 0), maxWaitMs);
    timer = setTimeout(() => {
      timer = null;
      plan();
    }, wait);
  };

  return {
    register: (job) => {
      checkSchedule(job.schedule);
      if (entries.has(job.id))
        throw new Error(`A job with the id "${job.id}" is already registered`);
      const entry: Entry = {
        job,
        stored: stored[job.id] ?? EMPTY,
        startPending: job.runAtStart === true,
        since: now(),
        running: null,
        controller: null,
      };
      entries.set(job.id, entry);
      emit();
      plan();
      return () => {
        if (entries.get(job.id) !== entry) return;
        entries.delete(job.id);
        entry.controller?.abort();
        emit();
      };
    },
    start: async () => {
      if (state !== "idle") return;
      // A load that throws at once (a sync read of a missing file) is no last runs too.
      const loaded = await Promise.resolve()
        .then(() => store.load())
        .catch(() => ({}));
      stored = { ...loaded };
      const at = now();
      for (const entry of entries.values()) {
        entry.stored = stored[entry.job.id] ?? EMPTY;
        entry.since = at;
      }
      state = "running";
      emit();
      plan();
    },
    stop: async () => {
      state = "stopped";
      if (timer !== null) clearTimeout(timer);
      timer = null;
      const running: Promise<void>[] = [];
      for (const entry of entries.values()) {
        entry.controller?.abort();
        if (entry.running !== null) running.push(entry.running);
      }
      await Promise.all(running);
      emit();
    },
    runNow: (id) => {
      const entry = entries.get(id);
      if (entry === undefined)
        return Promise.reject(new Error(`No job with the id "${id}"`));
      return entry.running ?? execute(entry, "manual", 0);
    },
    statuses: () =>
      [...entries.values()].map((entry) => {
        const enabled = isEnabled(entry);
        return {
          id: entry.job.id,
          label: entry.job.label,
          schedule: entry.job.schedule,
          isRunning: entry.running !== null,
          isEnabled: enabled,
          lastRunAt: ms(entry.stored.lastRunAt),
          lastResult: entry.stored.lastResult,
          lastError: entry.stored.lastError,
          nextRunAt:
            state === "running" && entry.running === null && enabled
              ? Math.max(dueAt(entry), now())
              : null,
        };
      }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export type {
  Job,
  JobContext,
  JobStatus,
  RunReason,
  Scheduler,
  SchedulerOptions,
  SchedulerStore,
  StoredJob,
};
export { createScheduler };
