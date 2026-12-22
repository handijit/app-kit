import { describe, expect, test, vi } from "vitest";

import { createLeaveQuestion } from "../../lib/program/program-leave";

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe("createLeaveQuestion", () => {
  test("should let a page without unsaved work close", () => {
    const ask = vi.fn(async () => true);
    const leave = createLeaveQuestion({ ask });
    expect(leave.isHeld(vi.fn())).toBe(false);
    leave.report(true);
    leave.report(false);
    expect(leave.isHeld(vi.fn())).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  test("should ask once and go on with the last thing asked for", async () => {
    let answer: (leaves: boolean) => void = () => undefined;
    const ask = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        })
    );
    const leave = createLeaveQuestion({ ask });
    leave.report(true);
    const close = vi.fn();
    const quit = vi.fn();
    expect(leave.isHeld(close)).toBe(true);
    expect(leave.isHeld(quit)).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    answer(true);
    await settled();
    expect(close).not.toHaveBeenCalled();
    expect(quit).toHaveBeenCalledTimes(1);
    expect(leave.isHeld(close)).toBe(false);
  });

  test("should never lock the program with a question that cannot be shown", async () => {
    const leave = createLeaveQuestion({
      ask: () => Promise.reject(new Error("no window")),
    });
    leave.report(true);
    const quit = vi.fn();
    leave.isHeld(quit);
    await settled();
    expect(quit).toHaveBeenCalled();
  });

  test("should ask again about work begun after a shutdown somebody called off", async () => {
    const leave = createLeaveQuestion({ ask: async () => false });
    leave.report(true);
    leave.release();
    expect(leave.isHeld(vi.fn())).toBe(false);
    leave.report(true);
    expect(leave.isHeld(vi.fn())).toBe(true);
  });
});
