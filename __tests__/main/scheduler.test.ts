import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createScheduler } from "@handijitcom/app-kit/main";
import type {
  Job,
  JobContext,
  SchedulerStore,
  StoredJob,
} from "@handijitcom/app-kit/main";

const START = Date.parse("2026-11-12T07:00:00.000Z"); // 10:00 in Istanbul
const MINUTE = 60_000;

const flush = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

const ok = (at: number): StoredJob => ({
  lastRunAt: new Date(at).toISOString(),
  lastOkAt: new Date(at).toISOString(),
  lastResult: "ok",
  lastError: null,
});

const memoryStore = (initial: Record<string, StoredJob> = {}) => {
  let data = initial;
  const store = {
    load: vi.fn(() => data),
    save: vi.fn((jobs: Record<string, StoredJob>) => {
      data = jobs;
    }),
    get data() {
      return data;
    },
  };
  return store;
};

/** A run that waits until it is let go. */
const deferred = () => {
  let release: (value?: unknown) => void = () => undefined;
  let fail: (cause: unknown) => void = () => undefined;
  const promise = new Promise((resolve, reject) => {
    release = resolve;
    fail = reject;
  });
  return { promise, release, fail };
};

const everyJob = (
  id: string,
  run: Job["run"] = () => undefined,
  extra: Partial<Job> = {}
): Job => ({
  id,
  label: id.toUpperCase(),
  schedule: { kind: "every", minutes: 15 },
  run,
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createScheduler: register", () => {
  test("should refuse a schedule that cannot run and a second job with an id", () => {
    const scheduler = createScheduler({ store: memoryStore() });
    expect(() =>
      scheduler.register(
        everyJob("a", undefined, {
          schedule: { kind: "every", minutes: 0 },
        })
      )
    ).toThrow(RangeError);
    scheduler.register(everyJob("a"));
    expect(() => scheduler.register(everyJob("a"))).toThrow(
      'A job with the id "a" is already registered'
    );
  });

  test("should run nothing before start", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", run));
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(run).toHaveBeenCalledTimes(0);
    expect(scheduler.statuses()).toEqual([
      {
        id: "a",
        label: "A",
        schedule: { kind: "every", minutes: 15 },
        isRunning: false,
        isEnabled: true,
        lastRunAt: null,
        lastResult: null,
        lastError: null,
        nextRunAt: null,
      },
    ]);
  });

  test("should remove a job, once, and let its id be used again", async () => {
    const listener = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.subscribe(listener);
    const remove = scheduler.register(everyJob("a"));
    expect(listener).toHaveBeenCalledTimes(1);
    remove();
    expect(scheduler.statuses()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
    const run = vi.fn();
    scheduler.register(everyJob("a", run));
    // The first job's remover does not remove the second.
    remove();
    expect(scheduler.statuses().length).toBe(1);
    expect(listener).toHaveBeenCalledTimes(3);
    await scheduler.start();
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("createScheduler: start", () => {
  test("should run a job that never ran at once, then every few minutes", async () => {
    const store = memoryStore();
    const contexts: Omit<JobContext, "signal">[] = [];
    const scheduler = createScheduler({ store });
    scheduler.register(
      everyJob("a", ({ reason, since, missed }) => {
        contexts.push({ reason, since, missed });
      })
    );
    await scheduler.start();
    await flush();
    expect(contexts).toEqual([{ reason: "schedule", since: null, missed: 1 }]);
    expect(store.save).toHaveBeenCalledTimes(1);
    expect(store.data).toEqual({ a: ok(START) });
    expect(scheduler.statuses()[0]).toMatchObject({
      lastRunAt: START,
      lastResult: "ok",
      nextRunAt: START + 15 * MINUTE,
    });
    await vi.advanceTimersByTimeAsync(15 * MINUTE - 1);
    expect(contexts.length).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(contexts[1]).toEqual({
      reason: "schedule",
      since: START,
      missed: 1,
    });
  });

  test("should make up the times missed while the program was closed, once", async () => {
    const store = memoryStore({ a: ok(START - 60 * MINUTE) });
    const run = vi.fn();
    const scheduler = createScheduler({ store });
    scheduler.register(everyJob("a", run));
    await scheduler.start();
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      reason: "catch-up",
      since: START - 60 * MINUTE,
      missed: 4,
    });
  });

  test("should skip to the next time without catch-up", async () => {
    const store = memoryStore({ a: ok(START - 60 * MINUTE) });
    const run = vi.fn();
    const scheduler = createScheduler({ store });
    scheduler.register(everyJob("a", run, { catchUp: false }));
    await scheduler.start();
    await flush();
    expect(run).toHaveBeenCalledTimes(0);
    expect(scheduler.statuses()[0]?.nextRunAt).toBe(START + 15 * MINUTE);
    await vi.advanceTimersByTimeAsync(15 * MINUTE);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("should count from the start, not the last run, without catch-up", async () => {
    const store = memoryStore({ a: ok(START - 5 * MINUTE) });
    const scheduler = createScheduler({ store });
    scheduler.register(everyJob("a", undefined, { catchUp: false }));
    await scheduler.start();
    expect(scheduler.statuses()[0]?.nextRunAt).toBe(START + 15 * MINUTE);
  });

  test("should wait for a daily job's first time", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register({
      id: "nightly",
      label: "Gece yedeği",
      schedule: { kind: "daily", at: "02:30" },
      run,
    });
    await scheduler.start();
    const next = Date.parse("2026-11-12T23:30:00.000Z");
    expect(scheduler.statuses()[0]?.nextRunAt).toBe(next);
    await vi.advanceTimersByTimeAsync(next - START - 1);
    expect(run).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      reason: "schedule",
      missed: 1,
    });
  });

  test("should run a daily job in the scheduler's time zone", async () => {
    const scheduler = createScheduler({
      store: memoryStore(),
      timeZone: "UTC",
    });
    scheduler.register({
      id: "d",
      label: "D",
      schedule: { kind: "day-change" },
      run: () => undefined,
    });
    await scheduler.start();
    expect(scheduler.statuses()[0]?.nextRunAt).toBe(
      Date.parse("2026-11-13T00:00:00.000Z")
    );
  });

  test("should run a runAtStart job at once, with the times it missed", async () => {
    const store = memoryStore({
      daily: ok(Date.parse("2026-11-09T23:30:00.000Z")),
    });
    const fresh = vi.fn();
    const daily = vi.fn();
    const scheduler = createScheduler({ store });
    scheduler.register(everyJob("fresh", fresh, { runAtStart: true }));
    scheduler.register({
      id: "daily",
      label: "Daily",
      schedule: { kind: "daily", at: "02:30" },
      run: daily,
      runAtStart: true,
    });
    await scheduler.start();
    await flush();
    expect(fresh.mock.calls[0]?.[0]).toMatchObject({
      reason: "start",
      since: null,
      missed: 0,
    });
    expect(daily.mock.calls[0]?.[0]).toMatchObject({
      reason: "start",
      missed: 2,
    });
  });

  test("should run a runAtStart job registered after start at once", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    await scheduler.start();
    scheduler.register({
      id: "scan",
      label: "Scan",
      schedule: { kind: "day-change" },
      run,
      runAtStart: true,
    });
    await flush();
    expect(run.mock.calls[0]?.[0]).toMatchObject({ reason: "start" });
  });

  test("should start once, and never after stop", async () => {
    const store = memoryStore();
    const scheduler = createScheduler({ store });
    await scheduler.start();
    await scheduler.start();
    expect(store.load).toHaveBeenCalledTimes(1);
    await scheduler.stop();
    await scheduler.start();
    expect(store.load).toHaveBeenCalledTimes(1);
  });

  test("should start with no last runs when the store's load rejects", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({
      store: {
        load: async () => Promise.reject(new Error("no file")),
        save: () => undefined,
      },
    });
    scheduler.register(everyJob("a", run));
    await scheduler.start();
    await flush();
    expect(run.mock.calls[0]?.[0]).toMatchObject({ since: null });
  });

  test("should read a store that answers a promise", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({
      store: {
        load: async () => Promise.resolve({ a: ok(START - 30 * MINUTE) }),
        save: async () => Promise.reject(new Error("disk")),
      },
    });
    scheduler.register(everyJob("a", run));
    await scheduler.start();
    await flush();
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      reason: "catch-up",
      missed: 2,
    });
    expect(scheduler.statuses()[0]?.lastResult).toBe("ok");
  });

  test("should keep the stored runs of a job registered after start", async () => {
    const store = memoryStore({ late: ok(START - 5 * MINUTE) });
    const scheduler = createScheduler({ store });
    await scheduler.start();
    scheduler.register(everyJob("late"));
    expect(scheduler.statuses()[0]).toMatchObject({
      lastRunAt: START - 5 * MINUTE,
      nextRunAt: START + 10 * MINUTE,
    });
  });
});

describe("createScheduler: failures", () => {
  test("should keep a failure's sentence and retry after retryMs", async () => {
    const onError = vi.fn();
    const cause = new Error("Kur alınamadı");
    const run = vi.fn(() => {
      throw cause;
    });
    const store = memoryStore();
    const scheduler = createScheduler({ store, onError, retryMs: 2 * MINUTE });
    const job = everyJob("a", run);
    scheduler.register(job);
    await scheduler.start();
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(job, cause);
    expect(scheduler.statuses()[0]).toMatchObject({
      lastRunAt: START,
      lastResult: "failed",
      lastError: "Kur alınamadı",
      nextRunAt: START + 2 * MINUTE,
    });
    expect(store.data.a).toEqual({
      lastRunAt: new Date(START).toISOString(),
      lastOkAt: null,
      lastResult: "failed",
      lastError: "Kur alınamadı",
    });
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(run).toHaveBeenCalledTimes(2);
  });

  test("should keep the last good run through a failure", async () => {
    let fail = false;
    const sinces: (number | null)[] = [];
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(
      everyJob("a", async ({ since }) => {
        sinces.push(since);
        if (fail) throw new Error("x");
        return Promise.resolve();
      })
    );
    await scheduler.start();
    await flush();
    fail = true;
    await vi.advanceTimersByTimeAsync(15 * MINUTE);
    expect(scheduler.statuses()[0]).toMatchObject({
      lastResult: "failed",
      lastRunAt: START + 15 * MINUTE,
      // Retried retryMs after the failure.
      nextRunAt: START + 20 * MINUTE,
    });
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(sinces).toEqual([null, START, START]);
  });

  test("should write a failure that is not an Error, or through messageOf", async () => {
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", async () => Promise.reject("plain")));
    scheduler.register(
      everyJob("b", async () => Promise.reject(new Error("x")))
    );
    const custom = createScheduler({
      store: memoryStore(),
      messageOf: () => "İş yapılamadı.",
    });
    custom.register(everyJob("c", async () => Promise.reject(new Error("x"))));
    await scheduler.start();
    await custom.start();
    await flush();
    expect(scheduler.statuses().map((status) => status.lastError)).toEqual([
      "plain",
      "x",
    ]);
    expect(custom.statuses()[0]?.lastError).toBe("İş yapılamadı.");
  });

  test("should abort a run that takes longer than its timeout", async () => {
    const signals: AbortSignal[] = [];
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(
      everyJob(
        "slow",
        async ({ signal }) => {
          signals.push(signal);
          return new Promise(() => undefined);
        },
        { timeoutMs: 1000 }
      )
    );
    await scheduler.start();
    await flush();
    expect(scheduler.statuses()[0]?.isRunning).toBe(true);
    expect(scheduler.statuses()[0]?.nextRunAt).toBe(null);
    await vi.advanceTimersByTimeAsync(999);
    expect(signals[0]?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(scheduler.statuses()[0]).toMatchObject({
      isRunning: false,
      lastResult: "failed",
      lastError: '"SLOW" did not finish in 1000 ms',
    });
  });

  test("should give a run ten minutes by default", async () => {
    const signals: AbortSignal[] = [];
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(
      everyJob("slow", async ({ signal }) => {
        signals.push(signal);
        return new Promise(() => undefined);
      })
    );
    await scheduler.start();
    await vi.advanceTimersByTimeAsync(10 * MINUTE - 1);
    expect(signals[0]?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0]?.aborted).toBe(true);
  });

  test("should retry a stored failure without a run time on schedule", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({
      store: memoryStore({
        a: {
          lastRunAt: null,
          lastOkAt: null,
          lastResult: "failed",
          lastError: "x",
        },
      }),
    });
    scheduler.register(everyJob("a", run));
    await scheduler.start();
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("createScheduler: running", () => {
  test("should run one job at a time by default", async () => {
    const first = deferred();
    const a = vi.fn(async () => first.promise);
    const b = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", a));
    scheduler.register(everyJob("b", b));
    await scheduler.start();
    await flush();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(0);
    first.release();
    await flush();
    expect(b).toHaveBeenCalledTimes(1);
  });

  test("should run as many jobs at once as concurrency allows", async () => {
    const a = vi.fn(async () => new Promise(() => undefined));
    const b = vi.fn(async () => new Promise(() => undefined));
    const scheduler = createScheduler({ store: memoryStore(), concurrency: 2 });
    scheduler.register(everyJob("a", a));
    scheduler.register(everyJob("b", b));
    await scheduler.start();
    await flush();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  test("should not run a disabled job", async () => {
    let enabled = false;
    const run = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", run, { isEnabled: () => enabled }));
    await scheduler.start();
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    expect(run).toHaveBeenCalledTimes(0);
    expect(scheduler.statuses()[0]).toMatchObject({
      isEnabled: false,
      nextRunAt: null,
    });
    enabled = true;
    // Noticed at the next look at the clock (maxWaitMs).
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("should look at the clock at least every maxWaitMs", async () => {
    const run = vi.fn();
    let clock = START;
    const scheduler = createScheduler({
      store: memoryStore(),
      now: () => clock,
      maxWaitMs: 1000,
    });
    scheduler.register({
      id: "d",
      label: "D",
      schedule: { kind: "day-change" },
      run,
    });
    await scheduler.start();
    // The computer slept: the clock jumped past midnight.
    clock = Date.parse("2026-11-12T21:00:00.000Z");
    await vi.advanceTimersByTimeAsync(999);
    expect(run).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("should not keep the run of a job removed while it ran", async () => {
    const release = deferred();
    const signals: AbortSignal[] = [];
    const store = memoryStore();
    const scheduler = createScheduler({ store });
    const remove = scheduler.register(
      everyJob("a", async ({ signal }) => {
        signals.push(signal);
        return release.promise;
      })
    );
    await scheduler.start();
    await flush();
    remove();
    expect(signals[0]?.aborted).toBe(true);
    release.release();
    await flush();
    expect(store.save).toHaveBeenCalledTimes(0);
    expect(store.data).toEqual({});
  });
});

describe("createScheduler: runNow", () => {
  test("should run a job now, with the reason manual", async () => {
    const run = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", run));
    await scheduler.runNow("a");
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      reason: "manual",
      missed: 0,
      since: null,
    });
    expect(scheduler.statuses()[0]?.lastResult).toBe("ok");
    // Before start nothing else runs.
    await vi.advanceTimersByTimeAsync(30 * MINUTE);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("should answer the run in progress instead of a second one", async () => {
    const release = deferred();
    const run = vi.fn(async () => release.promise);
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", run));
    const first = scheduler.runNow("a");
    const second = scheduler.runNow("a");
    expect(second).toBe(first);
    release.release();
    await first;
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("should reject an unknown job", async () => {
    const scheduler = createScheduler({ store: memoryStore() });
    await expect(scheduler.runNow("nope")).rejects.toThrow(
      'No job with the id "nope"'
    );
  });

  test("should answer once a failed run is kept, without rejecting", async () => {
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(everyJob("a", () => Promise.reject(new Error("x"))));
    await expect(scheduler.runNow("a")).resolves.toBe(undefined);
    expect(scheduler.statuses()[0]?.lastResult).toBe("failed");
  });
});

describe("createScheduler: stop", () => {
  test("should abort the runs in progress and wait for them", async () => {
    const signals: AbortSignal[] = [];
    let finished = false;
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.register(
      everyJob(
        "a",
        async ({ signal }) =>
          new Promise<void>((resolve) => {
            signals.push(signal);
            signal.addEventListener("abort", () => {
              finished = true;
              resolve();
            });
          })
      )
    );
    scheduler.register(everyJob("idle", undefined, { isEnabled: () => false }));
    await scheduler.start();
    await flush();
    const listener = vi.fn();
    scheduler.subscribe(listener);
    await scheduler.stop();
    expect(signals[0]?.aborted).toBe(true);
    expect(finished).toBe(true);
    expect(listener).toHaveBeenCalled();
    expect(scheduler.statuses()[0]?.nextRunAt).toBe(null);
    // The clock is stopped.
    const run = vi.fn();
    scheduler.register(everyJob("late", run));
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(run).toHaveBeenCalledTimes(0);
  });

  test("should stop a scheduler that never started", async () => {
    const listener = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    scheduler.subscribe(listener);
    await scheduler.stop();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("createScheduler: subscribe", () => {
  test("should tell a listener of every change until it unsubscribes", async () => {
    const listener = vi.fn();
    const scheduler = createScheduler({ store: memoryStore() });
    const unsubscribe = scheduler.subscribe(listener);
    scheduler.register(everyJob("a"));
    expect(listener).toHaveBeenCalledTimes(1);
    await scheduler.start();
    await flush();
    // start, the run's start and its end.
    expect(listener).toHaveBeenCalledTimes(4);
    unsubscribe();
    await scheduler.runNow("a");
    expect(listener).toHaveBeenCalledTimes(4);
  });

  test("should use the clock it is given, and Date.now by default", async () => {
    const store: SchedulerStore = memoryStore();
    const scheduler = createScheduler({ store, now: () => 5 });
    scheduler.register(everyJob("a"));
    await scheduler.runNow("a");
    expect(scheduler.statuses()[0]?.lastRunAt).toBe(5);
  });
});
