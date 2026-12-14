import { defineTrialCounters } from "@handijitcom/engine-kit";
import { describe, expect, test, vi } from "vitest";

import { createProgramGuard } from "../../lib/program/program-guard";

const COUNTERS = defineTrialCounters([
  { key: "kayit", label: "kayıt", window: "total" },
  { key: "not", label: "not", window: "total" },
]);

const licenseOf = (
  entitled: boolean,
  limits: Record<string, number> = { kayit: 3 }
) => ({
  isEntitled: () => entitled,
  check: (limit?: string, used = 0) =>
    limit === undefined ||
    limits[limit] === undefined ||
    used < (limits[limit] as number)
      ? { isAllowed: true as const }
      : {
          isAllowed: false as const,
          reason: "limit-reached" as const,
          limit,
          max: limits[limit] as number,
        },
  getState: () => ({ limits }),
});

const guardOf = (
  entitled = true,
  used: Record<string, number> = { kayit: 2 },
  limits?: Record<string, number>
) =>
  createProgramGuard({
    license: licenseOf(entitled, limits) as never,
    counters: COUNTERS,
    writes: ["records:save", "records:import-commit"],
    rules: {
      "records:save": (input) =>
        (input as { id?: string }).id === undefined ? "kayit" : null,
      "records:import-commit": () => ["kayit"],
    },
    usage: vi.fn(async () => used),
  });

describe("createProgramGuard", () => {
  test("should let reads and writes within the trial through", async () => {
    const guard = guardOf();
    expect(await guard.check("records:list", {})).toBeNull();
    expect(await guard.check("records:save", {})).toBeNull();
    expect(await guard.check("records:save", { id: "x" })).toBeNull();
  });

  test("should refuse a counted write at its limit and every write without a licence", async () => {
    expect(
      await guardOf(true, { kayit: 3 }).check("records:save", {})
    ).toMatchObject({
      ok: false,
      code: "LIMIT_REACHED",
      details: { reason: "trialLimit" },
    });
    expect(
      await guardOf(false).check("records:save", { id: "x" })
    ).toMatchObject({
      ok: false,
      code: "NOT_ENTITLED",
      details: { reason: "readOnly" },
    });
    expect(await guardOf(false).check("records:list", {})).toBeNull();
  });

  test("should let an import commit add only what the trial leaves", async () => {
    expect(
      await guardOf(true, { kayit: 1 }).limitImport("records:import-commit", {
        batch: "b",
      })
    ).toEqual({
      batch: "b",
      maxCreates: 2,
    });
    expect(
      await guardOf(true, { kayit: 9 }).limitImport("records:import-commit", {})
    ).toEqual({ maxCreates: 0 });
    expect(
      await guardOf(true, {}, {}).limitImport("records:import-commit", { a: 1 })
    ).toEqual({ a: 1 });
    expect(await guardOf().limitImport("records:save", { a: 1 })).toEqual({
      a: 1,
    });
    const none = createProgramGuard({
      license: licenseOf(true) as never,
      counters: COUNTERS,
      writes: [],
      usage: async () => ({}),
    });
    expect(await none.limitImport("records:import-commit", { a: 1 })).toEqual({
      a: 1,
    });
  });

  test("should read a rule that names no counter as none", async () => {
    const guard = createProgramGuard({
      license: licenseOf(true) as never,
      counters: COUNTERS,
      writes: ["records:import-commit"],
      rules: { "records:import-commit": () => null },
      usage: async () => ({}),
    });
    expect(await guard.limitImport("records:import-commit", { a: 1 })).toEqual({
      a: 1,
    });
  });

  test("should list the limited counters with their use", async () => {
    expect(await guardOf().usage()).toEqual([
      { key: "kayit", label: "kayıt", used: 2, max: 3 },
    ]);
    expect(await guardOf(true, {}).usage()).toEqual([
      { key: "kayit", label: "kayıt", used: 0, max: 3 },
    ]);
  });
});

describe("countsOf", () => {
  test("should read the counters from a bare or a wrapped answer, and nothing from a refusal", async () => {
    const { countsOf } = await import("../../lib/program/program-guard");
    expect(countsOf({ kayit: 2 })).toEqual({ kayit: 2 });
    expect(countsOf({ ok: true, value: { kayit: 3 } })).toEqual({ kayit: 3 });
    expect(countsOf({ ok: true, value: 7 })).toEqual({});
    expect(countsOf({ ok: false, code: "X" })).toEqual({});
    expect(countsOf(null)).toEqual({});
    expect(countsOf("text")).toEqual({});
  });
});
