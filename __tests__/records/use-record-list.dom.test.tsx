import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useRecordList, useRefLabels } from "../../lib/records";
import type { ListQuery, RecordRow, RefLabels } from "../../lib/records";
import { PRODUCT, product } from "./support/products";

type Page = {
  rows: readonly RecordRow[];
  nextCursor: string | null;
  total: number;
  isTotalCapped?: boolean;
};

/** A list channel whose every call waits until the test answers it. */
const deferredList = () => {
  const calls: {
    query: unknown;
    resolve: (page: Page) => void;
    reject: (cause: Error) => void;
  }[] = [];
  const list = vi.fn(
    (query: unknown) =>
      new Promise<Page>((resolve, reject) => {
        calls.push({ query, resolve, reject });
      })
  );
  return { list, calls };
};

const INITIAL: ListQuery = {
  search: "",
  filters: {},
  sort: { field: "name", direction: "asc" },
  deleted: "exclude",
};

const flush = async (): Promise<void> => {
  await act(async () => {
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
  });
};

describe("useRecordList", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("read again, it is as long as it was", async () => {
    const rows = [1, 2, 3].map((id) => product(String(id), {}));
    const list = vi.fn(async (query: unknown) => {
      const at = Number((query as { cursor: string | null }).cursor ?? "0");
      return {
        rows: rows.slice(at, at + 1),
        nextCursor: at < 2 ? String(at + 1) : null,
        total: 3,
      };
    });
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL, pageSize: 1 })
    );
    await flush();
    act(() => result.current.loadMore());
    await flush();
    expect(result.current.rows).toHaveLength(2);
    act(() => result.current.reload());
    await flush();
    expect(result.current.rows).toHaveLength(2);
    expect(result.current.hasMore).toBe(true);
    // Another search starts over.
    act(() => result.current.setSort({ field: "name", direction: "desc" }));
    await flush();
    expect(result.current.rows).toHaveLength(1);
  });

  test("should ask the first page at once and show it", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL })
    );
    expect(result.current.isLoading).toBe(true);
    expect(calls[0]?.query).toEqual({
      search: undefined,
      filters: {},
      sort: { field: "name", direction: "asc" },
      deleted: "exclude",
      cursor: null,
      limit: 100,
    });
    calls[0]?.resolve({
      rows: [product("a", { name: "A" })],
      nextCursor: null,
      total: 1,
    });
    await flush();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.rows.map((row) => row.id)).toEqual(["a"]);
    expect(result.current.total).toBe(1);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.error).toBeNull();
  });

  test("should run the search once typing pauses, trimmed", async () => {
    vi.useFakeTimers();
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL })
    );
    act(() => {
      result.current.setSearch(" ça");
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    act(() => {
      result.current.setSearch(" çay ");
    });
    act(() => {
      vi.advanceTimersByTime(119);
    });
    expect(calls.length).toBe(1);
    expect(result.current.query.search).toBe(" çay ");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(calls.length).toBe(2);
    expect(calls[1]?.query).toMatchObject({ search: "çay" });
    expect(result.current.sent.search).toBe("çay");
    // Clearing the filters clears the search at once.
    act(() => {
      result.current.setFilter("category", ["food"]);
    });
    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.query).toMatchObject({ search: "", filters: {} });
    expect(calls.at(-1)?.query).not.toHaveProperty("search");
    expect(calls.at(-1)?.query).toMatchObject({ filters: {} });
    await flush();
  });

  test("should drop a stale first page: only the latest query's answer shows", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL, searchDelayMs: 0 })
    );
    act(() => {
      result.current.setSort({ field: "price", direction: "desc" });
    });
    await flush();
    expect(calls.length).toBe(2);
    calls[1]?.resolve({
      rows: [product("b", { name: "B" })],
      nextCursor: null,
      total: 1,
    });
    await flush();
    calls[0]?.resolve({
      rows: [product("a", { name: "A" })],
      nextCursor: null,
      total: 1,
    });
    calls[0]?.reject(new Error("late"));
    await flush();
    expect(result.current.rows.map((row) => row.id)).toEqual(["b"]);
    expect(result.current.error).toBeNull();
  });

  test("should show a failure in place of the rows of another query, and read again", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL })
    );
    calls[0]?.resolve({
      rows: [product("a", {})],
      nextCursor: "1",
      total: 2,
    });
    await flush();
    act(() => {
      result.current.setDeleted("only");
    });
    const late = calls.length;
    act(() => {
      result.current.reload();
    });
    calls[late - 1]?.reject(new Error("stale"));
    calls[late]?.reject(new Error("Veri dosyası okunamadı."));
    await flush();
    expect(result.current.error).toBe("Veri dosyası okunamadı.");
    expect(result.current.rows).toEqual([]);
    expect(result.current.total).toBeUndefined();
    expect(result.current.hasMore).toBe(false);
    expect(result.current.isLoading).toBe(false);
    act(() => {
      result.current.reload();
    });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
    calls.at(-1)?.resolve({ rows: [], nextCursor: null, total: 0 });
    await flush();
    expect(result.current.error).toBeNull();
  });

  test("should load the next page only while one exists and nothing loads; a failed or stale one is handled", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL, pageSize: 1 })
    );
    // Loading: no second call.
    act(() => {
      result.current.loadMore();
    });
    expect(calls.length).toBe(1);
    calls[0]?.resolve({ rows: [product("a", {})], nextCursor: "1", total: 3 });
    await flush();
    act(() => {
      result.current.loadMore();
    });
    expect(result.current.isLoading).toBe(true);
    expect(calls[1]?.query).toMatchObject({ cursor: "1", limit: 1 });
    calls[1]?.reject(new Error("Okunamadı."));
    await flush();
    expect(result.current.error).toBe("Okunamadı.");
    expect(result.current.rows.length).toBe(1);
    act(() => {
      result.current.loadMore();
    });
    calls[2]?.resolve({ rows: [product("b", {})], nextCursor: "2", total: 3 });
    await flush();
    expect(result.current.error).toBeNull();
    expect(result.current.rows.map((row) => row.id)).toEqual(["a", "b"]);
    expect(result.current.hasMore).toBe(true);
    act(() => {
      result.current.loadMore();
    });
    // A new query while the page loads: the page's answer is dropped.
    act(() => {
      result.current.setDeleted("only");
    });
    await flush();
    calls[3]?.resolve({ rows: [product("x", {})], nextCursor: null, total: 9 });
    calls[3]?.reject(new Error("late"));
    calls[4]?.resolve({ rows: [], nextCursor: null, total: 0 });
    await flush();
    expect(result.current.rows).toEqual([]);
    expect(result.current.hasMore).toBe(false);
    act(() => {
      result.current.loadMore();
    });
    expect(calls.length).toBe(5);
  });

  test("should count what the person searched or filtered no further than 10,000 (8.5)", async () => {
    vi.useFakeTimers();
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({
        client: { list },
        initial: { ...INITIAL, filters: { account: ["a"] } },
      })
    );
    // What the list opened on is counted whole.
    expect(calls[0]?.query).not.toHaveProperty("countLimit");
    act(() => {
      result.current.setFilter("kind", ["goods"]);
    });
    expect(calls[1]?.query).toMatchObject({ countLimit: 10_000 });
    calls[1]?.resolve({
      rows: [product("a", {})],
      nextCursor: "1",
      total: 10_000,
      isTotalCapped: true,
    });
    await flush();
    expect(result.current).toMatchObject({
      total: 10_000,
      isTotalCapped: true,
      hasMore: true,
    });
    expect(result.current.sent).not.toHaveProperty("countLimit");
    act(() => {
      result.current.loadMore();
    });
    expect(calls[2]?.query).toMatchObject({ cursor: "1", countLimit: 10_000 });
    act(() => {
      result.current.setFilter("kind", null);
    });
    expect(calls[3]?.query).not.toHaveProperty("countLimit");
    calls[3]?.resolve({ rows: [], nextCursor: null, total: 0 });
    await flush();
    expect(result.current.isTotalCapped).toBe(false);
    act(() => {
      result.current.setSearch("çay");
    });
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(calls[4]?.query).toMatchObject({
      search: "çay",
      countLimit: 10_000,
    });
  });

  test("should drop a failed next page that a newer query overtook", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL, pageSize: 1 })
    );
    calls[0]?.resolve({ rows: [product("a", {})], nextCursor: "1", total: 2 });
    await flush();
    act(() => {
      result.current.loadMore();
    });
    act(() => {
      result.current.setSort({ field: "code", direction: "asc" });
    });
    calls[1]?.reject(new Error("late"));
    await flush();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  test("should read again when rows changed elsewhere; a new row before the count is known counts nothing", async () => {
    let tell: () => void = () => undefined;
    const unsubscribe = vi.fn();
    const { list, calls } = deferredList();
    const { result, unmount } = renderHook(() =>
      useRecordList({
        client: { list },
        initial: INITIAL,
        subscribe: (listener) => {
          tell = listener;
          return unsubscribe;
        },
      })
    );
    act(() => {
      result.current.put(product("n", {}), true);
    });
    expect(result.current.total).toBeUndefined();
    calls[0]?.resolve({ rows: [], nextCursor: null, total: 0 });
    await flush();
    act(() => {
      tell();
    });
    await flush();
    expect(calls.length).toBe(2);
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  test("should put a saved row in place or first, and count a new one", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL })
    );
    calls[0]?.resolve({
      rows: [product("a", { name: "A" }), product("b", { name: "B" })],
      nextCursor: null,
      total: 2,
    });
    await flush();
    act(() => {
      result.current.put(product("b", { name: "B2" }));
    });
    expect(result.current.rows.map((row) => row.name)).toEqual(["A", "B2"]);
    expect(result.current.total).toBe(2);
    act(() => {
      result.current.put(product("c", { name: "C" }), true);
    });
    expect(result.current.rows.map((row) => row.id)).toEqual(["c", "a", "b"]);
    expect(result.current.total).toBe(3);
  });

  test("should take hidden rows out of the count and bring them back when put back", async () => {
    const { list, calls } = deferredList();
    const { result } = renderHook(() =>
      useRecordList({ client: { list }, initial: INITIAL })
    );
    calls[0]?.resolve({
      rows: [product("a", {}), product("b", {})],
      nextCursor: null,
      total: 2,
    });
    await flush();
    let putBack: () => void = () => undefined;
    act(() => {
      putBack = result.current.hide(["a"]);
    });
    expect(result.current.rows.map((row) => row.id)).toEqual(["b"]);
    expect(result.current.total).toBe(1);
    act(() => {
      putBack();
    });
    expect(result.current.total).toBe(2);
    act(() => {
      result.current.setFilter("category", ["food"]);
    });
    expect(result.current.query.filters).toEqual({ category: ["food"] });
    act(() => {
      result.current.setFilter("category", null);
    });
    expect(result.current.query.filters).toEqual({});
  });
});

describe("useRefLabels", () => {
  const flushAll = flush;

  test("should read the names of the referenced records once, together, and keep them", async () => {
    const labels = vi.fn<RefLabels>(
      async (_record, ids) =>
        new Map(ids.filter((id) => id !== "s9").map((id) => [id, `Ad ${id}`]))
    );
    const rows = [
      product("p1", { supplier: "s1", supplier__display: "Rize Çay A.Ş." }),
      product("p2", { supplier: "s2" }),
      product("p3", { supplier: "s2" }),
      product("p4", { supplier: "s9" }),
      product("p5", { supplier: null }),
    ];
    const { result, rerender } = renderHook(
      ({ shown }: { shown: readonly RecordRow[] }) =>
        useRefLabels(PRODUCT, shown, labels),
      { initialProps: { shown: rows } }
    );
    await flushAll();
    expect(labels).toHaveBeenCalledTimes(1);
    expect(labels).toHaveBeenCalledWith("supplier", ["s2", "s9"]);
    const display = result.current;
    expect(display("supplier", rows[0] as RecordRow)).toBe("Rize Çay A.Ş.");
    expect(display("supplier", rows[1] as RecordRow)).toBe("Ad s2");
    expect(display("supplier", rows[3] as RecordRow)).toBeUndefined();
    expect(display("supplier", rows[4] as RecordRow)).toBeUndefined();
    expect(display("name", rows[1] as RecordRow)).toBeUndefined();
    expect(display("missing", rows[1] as RecordRow)).toBeUndefined();
    // The same ids again: nothing more is asked; a new one is, and adds to what is known.
    rerender({ shown: [...rows, product("p6", { supplier: "s3" })] });
    await flushAll();
    expect(labels).toHaveBeenCalledTimes(2);
    expect(labels).toHaveBeenLastCalledWith("supplier", ["s3"]);
    expect(result.current("supplier", { supplier: "s3" })).toBe("Ad s3");
    expect(result.current("supplier", { supplier: "s2" })).toBe("Ad s2");
  });

  test("should leave an id whose name could not be read as it is, and read nothing without labels", async () => {
    const labels = vi.fn<RefLabels>(async () => {
      throw new Error("Okunamadı.");
    });
    const row = product("p2", { supplier: "s2" });
    const { result } = renderHook(() => useRefLabels(PRODUCT, [row], labels));
    await flushAll();
    expect(labels).toHaveBeenCalledTimes(1);
    expect(result.current("supplier", row)).toBeUndefined();
    const bare = renderHook(() => useRefLabels(PRODUCT, [row], undefined));
    expect(bare.result.current("supplier", row)).toBeUndefined();
  });
});
