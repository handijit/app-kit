import type { DataClient } from "@handijitcom/data/electron";
import { describe, expect, test, vi } from "vitest";

import {
  createTestFaults,
  installTestFaults,
  recordOpenedLink,
} from "../../lib/program/program-test-faults";
import {
  programOpenedLinks,
  setProgramTestFault,
  TEST_FAULTS_KEY,
  TEST_OPENED_LINKS_KEY,
} from "../../lib/shared/program-test-faults";

const dataClient = () => {
  const client = {
    request: vi.fn(async () => "answer"),
    stop: vi.fn(),
    whenReady: vi.fn(),
    idleFor: vi.fn(() => 0),
  };
  return client as typeof client & DataClient;
};
const op = (channel: string) =>
  ({ type: "op", channel, input: {}, actorId: null }) as never;

describe("createTestFaults", () => {
  test("should pass every call through while no fault is set", async () => {
    const data = dataClient();
    const wrapped = createTestFaults().wrap(data);
    expect(await wrapped.request(op("a:list"))).toBe("answer");
    expect(await wrapped.request({ type: "manifest" } as never)).toBe("answer");
    expect(wrapped.stop).toBe(data.stop);
  });

  test("should fail a failing channel and leave the others", async () => {
    const faults = createTestFaults();
    const wrapped = faults.wrap(dataClient());
    faults.set("a:list", "fail");
    await expect(wrapped.request(op("a:list"))).rejects.toThrow(
      "Test arızası: a:list"
    );
    expect(await wrapped.request(op("b:list"))).toBe("answer");
    faults.set("a:list", null);
    expect(await wrapped.request(op("a:list"))).toBe("answer");
  });

  test("should hold a hanging channel until its fault is cleared", async () => {
    const faults = createTestFaults();
    const data = dataClient();
    const wrapped = faults.wrap(data);
    faults.set("a:list", "hang");
    faults.set("b:list", "hang");
    const first = wrapped.request(op("a:list"));
    const second = wrapped.request(op("b:list"));
    await Promise.resolve();
    expect(data.request).not.toHaveBeenCalled();
    faults.set("a:list", null);
    expect(await first).toBe("answer");
    faults.clear();
    expect(await second).toBe("answer");
  });

  test("should put the board on the global key", () => {
    const faults = createTestFaults();
    installTestFaults(faults);
    expect((globalThis as Record<string, unknown>)[TEST_FAULTS_KEY]).toBe(
      faults
    );
    delete (globalThis as Record<string, unknown>)[TEST_FAULTS_KEY];
  });
});

describe("setProgramTestFault", () => {
  const app = {
    evaluate: async <R, A>(
      run: (electron: unknown, arg: A) => R | Promise<R>,
      arg: A
    ) => run({}, arg),
  };

  test("should set the fault on the running program's board", async () => {
    const faults = createTestFaults();
    const set = vi.spyOn(faults, "set");
    installTestFaults(faults);
    await setProgramTestFault(app, "a:list", "hang");
    expect(set).toHaveBeenCalledWith("a:list", "hang");
    delete (globalThis as Record<string, unknown>)[TEST_FAULTS_KEY];
  });

  test("should refuse a program without test hooks", async () => {
    await expect(setProgramTestFault(app, "a:list", "fail")).rejects.toThrow(
      "no test faults"
    );
  });
});

describe("recordOpenedLink", () => {
  test("should keep the links a test build would have opened, for the test to read", async () => {
    const app = {
      evaluate: async <R, A>(
        run: (electron: unknown, arg: A) => R | Promise<R>,
        arg: A
      ): Promise<R> => run({}, arg),
    };
    expect(await programOpenedLinks(app)).toEqual([]);
    await recordOpenedLink("whatsapp://send?phone=905321234567&text=a");
    await recordOpenedLink("https://wa.me/905321234567?text=b");
    expect(await programOpenedLinks(app)).toEqual([
      "whatsapp://send?phone=905321234567&text=a",
      "https://wa.me/905321234567?text=b",
    ]);
    delete (globalThis as Record<string, unknown>)[TEST_OPENED_LINKS_KEY];
  });
});
