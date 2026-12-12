import { describe, expect, test, vi } from "vitest";

import { DEFAULT_LABELS } from "@handijitcom/app-kit";
import {
  bindSchedulerTray,
  schedulerTrayItems,
} from "@handijitcom/app-kit/main";
import type {
  JobStatus,
  Scheduler,
  SchedulerTray,
  TrayMenuItem,
} from "@handijitcom/app-kit/main";

const AT = Date.parse("2026-11-10T11:05:00.000Z"); // 14:05 in Istanbul

const status = (id: string, extra: Partial<JobStatus> = {}): JobStatus => ({
  id,
  label: id.toUpperCase(),
  schedule: { kind: "every", minutes: 15 },
  isRunning: false,
  isEnabled: true,
  lastRunAt: AT,
  lastResult: "ok",
  lastError: null,
  nextRunAt: null,
  ...extra,
});

const fakeScheduler = (initial: JobStatus[]) => {
  let current = initial;
  const listeners = new Set<() => void>();
  const runNow = vi.fn<(id: string) => Promise<void>>(async () =>
    Promise.resolve()
  );
  const scheduler: Scheduler = {
    register: () => () => undefined,
    start: async () => Promise.resolve(),
    stop: async () => Promise.resolve(),
    runNow,
    statuses: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return {
    scheduler,
    runNow,
    set: (next: JobStatus[]) => {
      current = next;
      for (const listener of listeners) listener();
    },
    listenerCount: () => listeners.size,
  };
};

const fakeTray = (destroyed?: () => boolean) => {
  const tray = {
    setItems: vi.fn<(items: readonly TrayMenuItem[]) => void>(),
    setTooltip: vi.fn<(tooltip: string) => void>(),
    ...(destroyed === undefined ? {} : { isDestroyed: destroyed }),
  } satisfies SchedulerTray;
  return tray;
};

describe("schedulerTrayItems", () => {
  test("should answer nothing without jobs", () => {
    expect(schedulerTrayItems(fakeScheduler([]).scheduler)).toEqual([]);
  });

  test("should write a line per job with its state, in Turkish", () => {
    const { scheduler } = fakeScheduler([
      status("ok"),
      status("failed", { lastResult: "failed", lastError: "Disk dolu." }),
      status("never", { lastRunAt: null, lastResult: null }),
      status("off", { isEnabled: false }),
      status("busy", { isRunning: true }),
      status("unknown", { lastResult: "failed", lastError: null }),
    ]);
    const items = schedulerTrayItems(scheduler);
    expect(items[0]).toEqual({
      id: "scheduler:heading",
      label: "Arka plan işleri",
      enabled: false,
    });
    expect(items.slice(1).map((item) => item.label)).toEqual([
      "OK — son: 10.11.2026 14:05",
      "FAILED — son deneme 10.11.2026 14:05, olmadı",
      "NEVER — henüz çalışmadı",
      "OFF — kapalı",
      "BUSY — çalışıyor",
      "UNKNOWN — son deneme 10.11.2026 14:05, olmadı",
    ]);
    expect(items[1]).toMatchObject({ id: "scheduler:ok", type: "submenu" });
    expect(items[2]?.submenu?.slice(1)).toEqual([
      { label: "Disk dolu.", enabled: false },
    ]);
    expect(items[6]?.submenu?.length).toBe(1);
    expect(items.slice(1).map((item) => item.submenu?.[0]?.enabled)).toEqual([
      true,
      true,
      true,
      false,
      false,
      true,
    ]);
    expect(items[1]?.submenu?.[0]).toMatchObject({
      id: "scheduler:ok:run",
      label: "Şimdi çalıştır",
    });
  });

  test("should run a job from its submenu, swallowing a rejection", async () => {
    const { scheduler, runNow } = fakeScheduler([status("a")]);
    runNow.mockRejectedValueOnce(new Error("gone"));
    const items = schedulerTrayItems(scheduler);
    items[1]?.submenu?.[0]?.click?.();
    await Promise.resolve();
    expect(runNow).toHaveBeenCalledTimes(1);
    expect(runNow).toHaveBeenCalledWith("a");
  });

  test("should take other words and another time format", () => {
    const { scheduler } = fakeScheduler([status("a")]);
    const items = schedulerTrayItems(
      scheduler,
      {
        ...DEFAULT_LABELS.scheduler,
        trayHeading: "Jobs",
        lastOk: (t) => `ok ${t}`,
      },
      (time) => String(time)
    );
    expect(items[0]?.label).toBe("Jobs");
    expect(items[1]?.label).toBe(`A — ok ${String(AT)}`);
  });
});

describe("bindSchedulerTray", () => {
  test("should show the jobs and the program's items, separated", () => {
    const { scheduler } = fakeScheduler([
      status("a"),
      status("b", { isEnabled: false }),
    ]);
    const tray = fakeTray();
    const quit: TrayMenuItem = { id: "quit", label: "Çık" };
    bindSchedulerTray({ scheduler, tray, programName: "Stok", items: [quit] });
    const items = tray.setItems.mock.calls[0]?.[0] ?? [];
    expect(items.length).toBe(5);
    expect(items[3]).toEqual({ type: "separator" });
    expect(items[4]).toBe(quit);
    expect(tray.setTooltip).toHaveBeenCalledWith(
      "Stok — pencere kapalıyken 1 iş sürüyor"
    );
  });

  test("should leave out the separator when one side is empty", () => {
    const quit: TrayMenuItem = { id: "quit", label: "Çık" };
    const empty = fakeTray();
    bindSchedulerTray({
      scheduler: fakeScheduler([]).scheduler,
      tray: empty,
      programName: "Stok",
      items: [quit],
    });
    expect(empty.setItems.mock.calls[0]?.[0]).toEqual([quit]);
    expect(empty.setTooltip).toHaveBeenCalledWith("Stok");

    const alone = fakeTray(() => false);
    bindSchedulerTray({
      scheduler: fakeScheduler([status("a")]).scheduler,
      tray: alone,
      programName: "Stok",
    });
    expect(alone.setItems.mock.calls[0]?.[0]?.length).toBe(2);
  });

  test("should say which job runs in the tooltip", () => {
    const { scheduler } = fakeScheduler([
      status("a"),
      status("b", { isRunning: true }),
    ]);
    const tray = fakeTray();
    bindSchedulerTray({ scheduler, tray, programName: "Stok" });
    expect(tray.setTooltip).toHaveBeenCalledWith("Stok — çalışıyor: B");
  });

  test("should keep the tray current until the binding stops", () => {
    const fake = fakeScheduler([status("a")]);
    const tray = fakeTray();
    const stop = bindSchedulerTray({
      scheduler: fake.scheduler,
      tray,
      programName: "Stok",
      labels: {
        ...DEFAULT_LABELS.scheduler,
        tooltip: (p, n) => `${p}:${String(n)}`,
      },
      formatTime: () => "t",
    });
    expect(tray.setItems).toHaveBeenCalledTimes(1);
    fake.set([status("a"), status("b")]);
    expect(tray.setItems).toHaveBeenCalledTimes(2);
    expect(tray.setTooltip).toHaveBeenLastCalledWith("Stok:2");
    expect(tray.setItems.mock.calls[1]?.[0]?.[1]?.label).toBe("A — son: t");
    stop();
    expect(fake.listenerCount()).toBe(0);
    fake.set([]);
    expect(tray.setItems).toHaveBeenCalledTimes(2);
  });

  test("should leave a destroyed tray alone", () => {
    let destroyed = false;
    const fake = fakeScheduler([status("a")]);
    const tray = fakeTray(() => destroyed);
    bindSchedulerTray({ scheduler: fake.scheduler, tray, programName: "Stok" });
    destroyed = true;
    fake.set([]);
    expect(tray.setItems).toHaveBeenCalledTimes(1);
    expect(tray.setTooltip).toHaveBeenCalledTimes(1);
  });
});
