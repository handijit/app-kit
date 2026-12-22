import { describe, expect, test, vi } from "vitest";

import { ProgramRefusalError } from "../../lib/index";
import { createHelpScreenOf } from "../../lib/program-react/engine/help-screen-of";
import { loadTiles } from "../../lib/program-react/engine/load-tiles";
import { sayError } from "../../lib/program-react/say-error";

describe("loadTiles", () => {
  test("should read each source once and leave out the ones that fail", async () => {
    const jobs = vi.fn(async () => 4);
    const data = await loadTiles(
      {
        jobs,
        stock: async () => {
          throw new Error("disk");
        },
        cash: async () => "12",
      },
      ["jobs", "jobs", "stock"]
    );
    expect(jobs).toHaveBeenCalledTimes(1);
    expect(data).toEqual({ jobs: 4, stock: null, cash: null });
  });

  test("should read every source unless some are named", async () => {
    expect(await loadTiles({ a: async () => 1, b: async () => 2 })).toEqual({
      a: 1,
      b: 2,
    });
    expect(await loadTiles({ a: async () => 1 }, [])).toEqual({ a: null });
  });

  test("should fail when nothing could be read, so an empty day is not shown", async () => {
    const failed = async (): Promise<number> => {
      throw new Error("first");
    };
    await expect(loadTiles({ a: failed, b: failed })).rejects.toThrow("first");
  });
});

describe("createHelpScreenOf", () => {
  const helpScreenOf = createHelpScreenOf([
    { id: "home", route: { view: "today" }, matches: ["orders"] },
    { id: "jobs", route: { view: "orders" }, matches: ["order"] },
  ]);

  test("should give the item's own screen, then the one a record's page belongs to", () => {
    expect(helpScreenOf({ view: "orders" })).toBe("jobs");
    expect(helpScreenOf({ view: "order" })).toBe("jobs");
    expect(helpScreenOf({ view: "settings" })).toBe("settings");
  });
});

describe("sayError", () => {
  test("should say a refusal's sentence and never a fault's text", () => {
    const refused = new ProgramRefusalError({
      ok: false,
      code: "X",
      message: "Bu kayıt silinemez.",
    });
    expect(sayError(refused)).toBe("Bu kayıt silinemez.");
    expect(refused.details).toEqual({});
    expect(
      new ProgramRefusalError({
        ok: false,
        code: "X",
        message: "Var.",
        details: { objectId: "a" },
      }).details
    ).toEqual({ objectId: "a" });
    expect(sayError(new Error("SQLITE_BUSY"))).toBe(
      "İşlem yapılamadı. Yeniden deneyin."
    );
    expect(sayError(null, "Okunamadı.")).toBe("Okunamadı.");
  });
});
