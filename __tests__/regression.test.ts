import { DataError, ServiceError } from "@handijitcom/data";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  DEFAULT_LABELS,
  isUserFacing,
  matchesShortcut,
  messageOf,
  parseKurus,
  redact,
  shiftRange,
  userMessageOf,
} from "@handijitcom/app-kit";
import { createScheduler } from "@handijitcom/app-kit/main";

afterEach(() => {
  vi.useRealTimers();
});

// Each test is named after a fault the 0.5.0 archive had, and fails when its fix is reverted.
describe("1.0.0", () => {
  test("should not move a month view of a year below 100 into the 1900s", () => {
    // Date.UTC reads the years 0–99 as 1900–1999.
    expect(shiftRange("month", "0050-06-15", 1)).toBe("0050-07-01");
    expect(shiftRange("month", "0001-02-10", -1)).toBe("0001-01-01");
    expect(shiftRange("month", "0099-12-01", 1)).toBe("0100-01-01");
  });

  test("should not leave an Authorization header's bearer token readable", () => {
    expect(redact("Authorization: Bearer abc123def456")).toBe(
      "Authorization: Bearer [gizli]"
    );
    expect(redact('"authorization": "Basic dXNlcjpwYXNz"')).toBe(
      '"authorization": "Basic [gizli]"'
    );
  });

  test("should not show the raw IPC text of a HANDLER_FAILED without a detail", () => {
    expect(messageOf("[HANDLER_FAILED] documents:get: ", "Olmadı.")).toBe(
      "Olmadı."
    );
    expect(
      messageOf(
        new Error(
          "Error invoking remote method 'a:b': Error: [HANDLER_FAILED] a:b:"
        )
      )
    ).toBe(messageOf(undefined));
  });

  test("should not read an error code from the code table's prototype", () => {
    expect(isUserFacing(new DataError("x", "toString"))).toBe(false);
    expect(isUserFacing(new DataError("x", "constructor"))).toBe(false);
    const refusal = new ServiceError("", "hasOwnProperty");
    expect(userMessageOf(refusal)).toBe(DEFAULT_LABELS.errors.unexpected);
  });

  test("should start with no last runs when the store's load throws at once", async () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const scheduler = createScheduler({
      store: {
        // A sync file read of a file that is not there yet.
        load: () => {
          throw new Error("ENOENT");
        },
        save: () => undefined,
      },
    });
    scheduler.register({
      id: "a",
      label: "A",
      schedule: { kind: "every", minutes: 15 },
      run,
    });
    await scheduler.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("should keep the clock going when the store's save throws at once", async () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const listener = vi.fn();
    const scheduler = createScheduler({
      store: {
        load: () => ({}),
        // A sync file write on a full disk.
        save: () => {
          throw new Error("ENOSPC");
        },
      },
    });
    scheduler.register({
      id: "a",
      label: "A",
      schedule: { kind: "every", minutes: 15 },
      run,
    });
    await scheduler.start();
    await vi.advanceTimersByTimeAsync(0);
    scheduler.subscribe(listener);
    await expect(scheduler.runNow("a")).resolves.toBe(undefined);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(scheduler.statuses()[0]?.lastResult).toBe("ok");
    expect(run).toHaveBeenCalledTimes(2);
  });

  test("should not undo on ⌘⇧Z, which is redo", () => {
    const redo = { key: "z", code: "KeyZ", shiftKey: true, metaKey: true };
    const event = { ctrlKey: false, altKey: false, ...redo };
    expect(matchesShortcut(event, "Mod+Z", "mac")).toBe(false);
    expect(matchesShortcut(event, "Mod+Shift+Z", "mac")).toBe(true);
    // A symbol some layouts type with Shift still matches without it in the shortcut.
    expect(
      matchesShortcut(
        {
          key: "?",
          code: "Slash",
          shiftKey: true,
          ctrlKey: false,
          altKey: false,
          metaKey: false,
        },
        "?",
        "mac"
      )
    ).toBe(true);
  });

  test("should not count the times before the start for a job that does not catch up", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-11-20T09:00:00.000Z"));
    const run = vi.fn();
    const scheduler = createScheduler({
      store: {
        // Last run five days before the start.
        load: () => ({
          a: {
            lastRunAt: "2026-11-15T09:00:00.000Z",
            lastOkAt: "2026-11-15T09:00:00.000Z",
            lastResult: "ok",
            lastError: null,
          },
        }),
        save: () => undefined,
      },
    });
    scheduler.register({
      id: "a",
      label: "A",
      schedule: { kind: "every", minutes: 60 },
      catchUp: false,
      runAtStart: false,
      run,
    });
    await scheduler.start();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      reason: "schedule",
      missed: 1,
    });
    await scheduler.stop();
  });

  test("should start despite a last run time the store damaged", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-11-20T09:00:00.000Z"));
    const run = vi.fn();
    const scheduler = createScheduler({
      store: {
        load: () => ({
          a: {
            lastRunAt: "dün",
            lastOkAt: "dün",
            lastResult: "ok",
            lastError: null,
          },
        }),
        save: () => undefined,
      },
    });
    scheduler.register({
      id: "a",
      label: "A",
      schedule: { kind: "daily", at: "02:00" },
      run,
    });
    await expect(scheduler.start()).resolves.toBe(undefined);
    await scheduler.stop();
  });

  test("should read a lira amount whose first group starts with zero as the contract does", () => {
    // @handijitcom/tr 1.1's parseLira reads "0.250" as 250 lira; the contract's grammar is 0,25.
    expect(parseKurus("0.250")).toBe(25);
    expect(parseKurus("₺0.250")).toBe(null);
    expect(parseKurus("0.250,00")).toBe(null);
    expect(parseKurus("₺3.490,50")).toBe(349050);
    expect(parseKurus("3.490,50 TL")).toBe(349050);
  });
});
