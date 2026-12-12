import { describe, expect, test, vi } from "vitest";

import { createDraftStore, memoryStorage } from "../../lib/records";
import type { DraftStorage } from "../../lib/records";

const DAY = 24 * 60 * 60_000;

describe("createDraftStore", () => {
  test("should keep a form's value under its key, with when, and drop it on discard", () => {
    let clock = 1_000;
    const storage = memoryStorage();
    const drafts = createDraftStore({ storage, now: () => clock });
    expect(drafts.load("cari:new")).toBeNull();
    expect(drafts.save("cari:new", { name: "Ayşe", phone: "" })).toBe(true);
    clock = 2_000;
    expect(drafts.load("cari:new")).toEqual({
      value: { name: "Ayşe", phone: "" },
      savedAt: 1_000,
    });
    expect(storage.getItem("hd-draft:cari:new")).toContain("Ayşe");
    drafts.discard("cari:new");
    expect(drafts.load("cari:new")).toBeNull();
  });

  test("should carry the contract's bigint amounts through the text at any depth", () => {
    const drafts = createDraftStore({ storage: memoryStorage() });
    const value = {
      amount: 125_000n,
      lines: [{ quantity: -3n, note: "x" }],
      plain: { "$hd:bigint": 5 },
      pair: { "$hd:bigint": "1", other: 2 },
    };
    drafts.save("fatura:new", value);
    expect(drafts.load("fatura:new")?.value).toEqual(value);
  });

  test("should drop an old draft instead of offering it, and prune every old one", () => {
    let clock = 0;
    const storage = memoryStorage();
    const drafts = createDraftStore({
      storage,
      now: () => clock,
      maxAgeMs: 2 * DAY,
    });
    drafts.save("a", 1);
    clock = DAY;
    drafts.save("b", 2);
    storage.setItem("other", "kept");
    clock = 2 * DAY;
    // Exactly the age limit is still offered.
    expect(drafts.load("a")?.value).toBe(1);
    clock = 2 * DAY + 1;
    expect(drafts.keys().sort()).toEqual(["a", "b"]);
    expect(drafts.prune()).toBe(1);
    expect(drafts.keys()).toEqual(["b"]);
    expect(storage.getItem("other")).toBe("kept");
    expect(drafts.load("a")).toBeNull();
  });

  test("should keep a draft for 30 days by default", () => {
    let clock = 0;
    const drafts = createDraftStore({
      storage: memoryStorage(),
      now: () => clock,
    });
    drafts.save("a", 1);
    clock = 30 * DAY;
    expect(drafts.load("a")?.value).toBe(1);
    clock = 30 * DAY + 1;
    expect(drafts.load("a")).toBeNull();
  });

  test("should drop an unreadable or foreign entry, never throw", () => {
    const storage = memoryStorage();
    const drafts = createDraftStore({ storage });
    for (const text of ["{nope", "null", '"text"', '{"value":1}', "{}"]) {
      storage.setItem("hd-draft:x", text);
      expect(drafts.load("x")).toBeNull();
      expect(storage.getItem("hd-draft:x")).toBeNull();
    }
  });

  test("should cost the draft, never the form, with a full or broken storage", () => {
    const broken: DraftStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("denied");
      },
      get length(): number {
        throw new Error("denied");
      },
    };
    const drafts = createDraftStore({ storage: broken, prefix: "p:" });
    expect(drafts.save("a", 1)).toBe(false);
    expect(drafts.load("a")).toBeNull();
    expect(() => {
      drafts.discard("a");
    }).not.toThrow();
    expect(drafts.keys()).toEqual([]);
    expect(drafts.prune()).toBe(0);
    // A value JSON cannot write (a loop) is not kept either.
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(createDraftStore({ storage: memoryStorage() }).save("l", loop)).toBe(
      false
    );
  });

  test("should find no keys in a storage that cannot list them", () => {
    const items = new Map<string, string>();
    const drafts = createDraftStore({
      storage: {
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => {
          items.set(key, value);
        },
        removeItem: (key) => {
          items.delete(key);
        },
      },
    });
    drafts.save("a", 1);
    expect(drafts.load("a")?.value).toBe(1);
    expect(drafts.keys()).toEqual([]);
    // A length without `key` lists nothing either.
    const counted = createDraftStore({
      storage: {
        getItem: () => null,
        setItem: () => undefined,
        removeItem: () => undefined,
        length: 2,
      },
    });
    expect(counted.keys()).toEqual([]);
  });

  test("should keep drafts in the window's localStorage, or in memory without a readable one", () => {
    const local = memoryStorage();
    vi.stubGlobal("localStorage", local);
    createDraftStore().save("a", 1);
    expect(local.getItem("hd-draft:a")).not.toBeNull();

    vi.stubGlobal("localStorage", undefined);
    const inMemory = createDraftStore();
    inMemory.save("b", 2);
    expect(inMemory.load("b")?.value).toBe(2);
    expect(memoryStorage().key?.(0)).toBeNull();
    expect(memoryStorage().length).toBe(0);

    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
    });
    const sandboxed = createDraftStore();
    expect(sandboxed.save("c", 3)).toBe(true);
    expect(sandboxed.keys()).toEqual(["c"]);
  });
});
