import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { createDataBus, DEFAULT_LABELS } from "../../lib/index";
import { createDataHooks, offsetPaging } from "../../lib/react";

type Contact = { id: number };
type ContactInput = { search: string; offset?: number; limit?: number };

type Channels = {
  "products:list": { input: { search: string }; output: string[] };
  "products:count": { input: undefined; output: number };
  "products:save": { input: { name: string }; output: { id: number } };
  "stock:list": { input: { id: number }; output: number };
  "contacts:page": {
    input: ContactInput;
    output: { rows: Contact[]; total: number };
  };
};

/** A call to main the test answers by hand. */
type Call = {
  channel: string;
  input: unknown;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
};

let calls: Call[];
const invoke = vi.fn(
  (channel: string, input: unknown) =>
    new Promise<unknown>((resolve, reject) => {
      calls.push({ channel, input, resolve, reject });
    })
);

/** Answers the call at `index` and lets React draw the answer. */
const answer = async (index: number, value: unknown): Promise<void> => {
  await act(async () => {
    calls[index]?.resolve(value);
    await Promise.resolve();
  });
};

const fail = async (index: number, error: unknown): Promise<void> => {
  await act(async () => {
    calls[index]?.reject(error);
    await Promise.resolve();
  });
};

const contacts = (from: number, count: number): Contact[] =>
  Array.from({ length: count }, (_, index) => ({ id: from + index }));

const PAGES = offsetPaging<ContactInput, Contact>(2);

beforeEach(() => {
  calls = [];
});

describe("createDataHooks", () => {
  test("should make its own bus from the options, or use the one given", () => {
    const bus = createDataBus();
    expect(createDataHooks<Channels>({ invoke, bus }).bus).toBe(bus);
    const own = createDataHooks<Channels>({
      invoke,
      bus: { areaOf: () => "all" },
    });
    expect(own.bus.areaOf("products:list")).toBe("all");
    expect(createDataHooks<Channels>({ invoke }).bus.areaOf("a:b")).toBe("a");
  });

  test("should call a channel once, without state", async () => {
    const { call } = createDataHooks<Channels>({ invoke });
    const saved = call("products:save", { name: "Vida" });
    expect(calls.map(({ channel, input }) => [channel, input])).toEqual([
      ["products:save", { name: "Vida" }],
    ]);
    calls[0]?.resolve({ id: 4 });
    await expect(saved).resolves.toEqual({ id: 4 });
    const counted = call("products:count");
    expect(calls[1]?.input).toBeUndefined();
    calls[1]?.resolve(3);
    await expect(counted).resolves.toBe(3);
  });
});

describe("useQuery", () => {
  test("should load a channel and show its answer", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result } = renderHook(() =>
      useQuery("products:list", { search: "" })
    );
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isRefreshing).toBe(false);
    expect(result.current.data).toBeUndefined();
    expect(calls[0]?.input).toEqual({ search: "" });
    await answer(0, ["Vida"]);
    expect(result.current.data).toEqual(["Vida"]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  test("should load a channel without input", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result } = renderHook(() => useQuery("products:count"));
    expect(calls[0]?.channel).toBe("products:count");
    expect(calls[0]?.input).toBeUndefined();
    await answer(0, 12);
    expect(result.current.data).toBe(12);
  });

  test("should not read again for a new input with the same content", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useQuery("products:list", { search }),
      { initialProps: { search: "vi" } }
    );
    await answer(0, ["Vida"]);
    rerender({ search: "vi" });
    expect(calls.length).toBe(1);
    expect(result.current.isRefreshing).toBe(false);
  });

  test("should keep the last answer on screen while the next input loads", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useQuery("products:list", { search }),
      { initialProps: { search: "vi" } }
    );
    await answer(0, ["Vida"]);
    rerender({ search: "som" });
    expect(result.current.data).toEqual(["Vida"]);
    expect(result.current.isRefreshing).toBe(true);
    expect(result.current.isLoading).toBe(false);
    await answer(1, ["Somun"]);
    expect(result.current.data).toEqual(["Somun"]);
    expect(result.current.isRefreshing).toBe(false);
  });

  test("should drop an answer that belongs to an input that is gone", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useQuery("products:list", { search }),
      { initialProps: { search: "a" } }
    );
    rerender({ search: "b" });
    rerender({ search: "c" });
    await answer(0, ["old"]);
    await fail(1, new Error("old failure"));
    expect(result.current.data).toBeUndefined();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);
    await answer(2, ["new"]);
    expect(result.current.data).toEqual(["new"]);
  });

  test("should drop an answer that comes after its screen is gone", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result, unmount } = renderHook(() =>
      useQuery("products:list", { search: "" })
    );
    unmount();
    await answer(0, ["late"]);
    expect(result.current.data).toBeUndefined();
  });

  test("should skip the call for a null input and drop what was read", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result, rerender } = renderHook(
      ({ id }: { id: number | null }) =>
        useQuery("stock:list", id === null ? null : { id }),
      { initialProps: { id: null as number | null } }
    );
    expect(calls.length).toBe(0);
    expect(result.current.isLoading).toBe(false);
    rerender({ id: 1 });
    await answer(0, 5);
    expect(result.current.data).toBe(5);
    rerender({ id: null });
    expect(result.current.data).toBeUndefined();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isRefreshing).toBe(false);
    rerender({ id: 2 });
    await fail(1, new Error("Stok okunamadı"));
    expect(result.current.error).toBe("Stok okunamadı");
    rerender({ id: null });
    expect(result.current.error).toBeNull();
    expect(calls.length).toBe(2);
  });

  test("should keep the data and give the reason when a reload fails", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const { result } = renderHook(() =>
      useQuery("products:list", { search: "" })
    );
    await answer(0, ["Vida"]);
    act(() => {
      result.current.reload();
    });
    expect(result.current.isRefreshing).toBe(true);
    await fail(1, new Error("Bağlantı yok"));
    expect(result.current.data).toEqual(["Vida"]);
    expect(result.current.error).toBe("Bağlantı yok");
    expect(result.current.isRefreshing).toBe(false);
    act(() => {
      result.current.reload();
    });
    await answer(2, ["Vida", "Somun"]);
    expect(result.current.error).toBeNull();
    expect(result.current.data).toEqual(["Vida", "Somun"]);
  });

  test("should write a failure for the user", async () => {
    const { useQuery } = createDataHooks<Channels>({ invoke });
    const reasons: [unknown, string][] = [
      [new Error("Disk dolu"), "Disk dolu"],
      [new Error(""), DEFAULT_LABELS.errors.unexpected],
      ["Yetki yok", "Yetki yok"],
      ["", DEFAULT_LABELS.errors.unexpected],
      [{ code: 5 }, DEFAULT_LABELS.errors.unexpected],
    ];
    for (const [index, [error, message]] of reasons.entries()) {
      const { result } = renderHook(() =>
        useQuery("products:list", { search: String(index) })
      );
      await fail(index, error);
      expect(result.current.error).toBe(message);
    }
  });

  test("should write a failure with the program's messageOf", async () => {
    const { useQuery } = createDataHooks<Channels>({
      invoke,
      messageOf: () => "Okunamadı",
    });
    const { result } = renderHook(() =>
      useQuery("products:list", { search: "" })
    );
    await fail(0, new Error("ENOENT"));
    expect(result.current.error).toBe("Okunamadı");
  });

  test("should read again when its area or a dependency changes", async () => {
    const connect = vi.fn();
    const hooks = createDataHooks<Channels>({
      invoke,
      bus: { depends: { stock: ["products"] } },
      connect,
    });
    const products = renderHook(() =>
      hooks.useQuery("products:list", { search: "" })
    );
    const stock = renderHook(() => hooks.useQuery("stock:list", { id: 1 }));
    expect(connect).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledWith(hooks.bus);
    await answer(0, ["Vida"]);
    await answer(1, 4);
    act(() => {
      hooks.invalidate("stock");
    });
    expect(calls.map(({ channel }) => channel).slice(2)).toEqual([
      "stock:list",
    ]);
    expect(stock.result.current.isRefreshing).toBe(true);
    await answer(2, 3);
    act(() => {
      hooks.invalidate("products");
    });
    expect(
      calls
        .map(({ channel }) => channel)
        .slice(3)
        .sort()
    ).toEqual(["products:list", "stock:list"]);
    act(() => {
      hooks.reloadAll();
    });
    expect(calls.length).toBe(7);
    expect(products.result.current.isRefreshing).toBe(true);
  });
});

describe("useAction", () => {
  test("should run a write, then read its area again", async () => {
    const hooks = createDataHooks<Channels>({ invoke });
    const list = renderHook(() =>
      hooks.useQuery("products:list", { search: "" })
    );
    const stock = renderHook(() => hooks.useQuery("stock:list", { id: 1 }));
    await answer(0, ["Vida"]);
    await answer(1, 4);
    const { result } = renderHook(() => hooks.useAction("products:save"));
    expect(result.current.isRunning).toBe(false);
    let saved: Promise<{ id: number }> = Promise.resolve({ id: 0 });
    act(() => {
      saved = result.current.run({ name: "Somun" });
    });
    expect(result.current.isRunning).toBe(true);
    expect(calls[2]?.input).toEqual({ name: "Somun" });
    await answer(2, { id: 9 });
    await expect(saved).resolves.toEqual({ id: 9 });
    expect(result.current.isRunning).toBe(false);
    expect(calls.slice(3).map(({ channel }) => channel)).toEqual([
      "products:list",
    ]);
    expect(list.result.current.isRefreshing).toBe(true);
    expect(stock.result.current.isRefreshing).toBe(false);
  });

  test("should read again the areas it names", async () => {
    const hooks = createDataHooks<Channels>({ invoke });
    renderHook(() => hooks.useQuery("products:list", { search: "" }));
    renderHook(() => hooks.useQuery("stock:list", { id: 1 }));
    const { result } = renderHook(() =>
      hooks.useAction("products:save", ["stock", "orders"])
    );
    let saved: Promise<unknown> = Promise.resolve();
    act(() => {
      saved = result.current.run({ name: "Somun" });
    });
    await answer(2, { id: 1 });
    await saved;
    expect(calls.slice(3).map(({ channel }) => channel)).toEqual([
      "stock:list",
    ]);
  });

  test("should run until the last of overlapping calls answers", async () => {
    const hooks = createDataHooks<Channels>({ invoke });
    const { result } = renderHook(() => hooks.useAction("products:save"));
    let first: Promise<unknown> = Promise.resolve();
    let second: Promise<unknown> = Promise.resolve();
    act(() => {
      first = result.current.run({ name: "a" });
      second = result.current.run({ name: "b" });
    });
    await answer(0, { id: 1 });
    await first;
    expect(result.current.isRunning).toBe(true);
    await answer(1, { id: 2 });
    await second;
    expect(result.current.isRunning).toBe(false);
  });

  test("should reject as the call does and read nothing again", async () => {
    const hooks = createDataHooks<Channels>({ invoke });
    renderHook(() => hooks.useQuery("products:list", { search: "" }));
    const { result } = renderHook(() => hooks.useAction("products:save"));
    let caught: Promise<unknown> = Promise.resolve();
    act(() => {
      caught = result.current.run({ name: "a" }).catch((error: unknown) => {
        return error;
      });
    });
    const failure = new Error("Kaydedilemedi");
    await fail(1, failure);
    await expect(caught).resolves.toBe(failure);
    expect(result.current.isRunning).toBe(false);
    expect(calls.length).toBe(2);
  });
});

describe("usePagedQuery", () => {
  const mountList = (search: string | null = "") => {
    const hooks = createDataHooks<Channels>({ invoke });
    return renderHook(
      ({ value }: { value: string | null }) =>
        hooks.usePagedQuery(
          "contacts:page",
          value === null ? null : { search: value },
          PAGES
        ),
      { initialProps: { value: search } }
    );
  };

  test("should skip a null input", () => {
    const { result } = mountList(null);
    expect(calls.length).toBe(0);
    expect(result.current.rows).toEqual([]);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.hasData).toBe(false);
    expect(result.current.isLoading).toBe(false);
    act(() => {
      result.current.loadMore();
    });
    expect(calls.length).toBe(0);
  });

  test("should load the first page, then further pages on demand", async () => {
    const { result } = mountList();
    expect(result.current.isLoading).toBe(true);
    act(() => {
      result.current.loadMore();
    });
    expect(calls.length).toBe(1);
    expect(calls[0]?.input).toEqual({ search: "", offset: 0, limit: 2 });
    const first = { rows: contacts(1, 2), total: 5 };
    await answer(0, first);
    expect(result.current.data).toBe(first);
    expect(result.current.rows).toEqual(contacts(1, 2));
    expect(result.current.total).toBe(5);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.hasData).toBe(true);
    act(() => {
      result.current.loadMore();
    });
    expect(result.current.isLoadingMore).toBe(true);
    // One further page at a time.
    act(() => {
      result.current.loadMore();
    });
    expect(calls.length).toBe(2);
    expect(calls[1]?.input).toEqual({ search: "", offset: 2, limit: 2 });
    await answer(1, { rows: contacts(3, 2), total: 5 });
    expect(result.current.isLoadingMore).toBe(false);
    expect(result.current.rows).toEqual(contacts(1, 4));
    act(() => {
      result.current.loadMore();
    });
    expect(calls[2]?.input).toEqual({ search: "", offset: 4, limit: 2 });
    await answer(2, { rows: contacts(5, 1), total: 5 });
    expect(result.current.rows).toEqual(contacts(1, 5));
    expect(result.current.hasMore).toBe(false);
    act(() => {
      result.current.loadMore();
    });
    expect(calls.length).toBe(3);
  });

  test("should keep the rows and try the same page again after a failure", async () => {
    const { result } = mountList();
    await answer(0, { rows: contacts(1, 2), total: 9 });
    act(() => {
      result.current.loadMore();
    });
    await fail(1, new Error("Sayfa okunamadı"));
    expect(result.current.moreError).toBe("Sayfa okunamadı");
    expect(result.current.rows).toEqual(contacts(1, 2));
    expect(result.current.hasMore).toBe(true);
    expect(result.current.error).toBeNull();
    act(() => {
      result.current.loadMore();
    });
    expect(calls[2]?.input).toEqual({ search: "", offset: 2, limit: 2 });
    await answer(2, { rows: contacts(3, 2), total: 9 });
    expect(result.current.moreError).toBeNull();
    expect(result.current.rows).toEqual(contacts(1, 4));
    act(() => {
      result.current.loadMore();
    });
    await fail(3, "Bağlantı koptu");
    expect(result.current.moreError).toBe("Bağlantı koptu");
    expect(result.current.rows).toEqual(contacts(1, 4));
    act(() => {
      result.current.loadMore();
    });
    expect(calls[4]?.input).toEqual({ search: "", offset: 4, limit: 2 });
  });

  test("should start over from the first page on a reload or a new filter", async () => {
    const { result, rerender } = mountList();
    await answer(0, { rows: contacts(1, 2), total: 6 });
    act(() => {
      result.current.loadMore();
    });
    await answer(1, { rows: contacts(3, 2), total: 6 });
    act(() => {
      result.current.reload();
    });
    expect(result.current.isRefreshing).toBe(true);
    await answer(2, { rows: contacts(1, 2), total: 6 });
    expect(result.current.rows).toEqual(contacts(1, 2));
    expect(result.current.hasMore).toBe(true);
    act(() => {
      result.current.loadMore();
    });
    expect(calls[3]?.input).toEqual({ search: "", offset: 2, limit: 2 });
    await fail(3, new Error("Sayfa okunamadı"));
    expect(result.current.rows).toEqual(contacts(1, 2));
    rerender({ value: "ali" });
    expect(calls[4]?.input).toEqual({ search: "ali", offset: 0, limit: 2 });
    await answer(4, { rows: contacts(10, 1), total: 1 });
    expect(result.current.rows).toEqual(contacts(10, 1));
    expect(result.current.moreError).toBeNull();
    expect(result.current.hasMore).toBe(false);
  });

  test("should give the first page's failure", async () => {
    const { result } = mountList();
    await fail(0, new Error("Liste okunamadı"));
    expect(result.current.error).toBe("Liste okunamadı");
    expect(result.current.hasData).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });
});

describe("offsetPaging", () => {
  test("should write the offset and limit over the input", () => {
    const paging = offsetPaging<ContactInput, Contact>(50);
    expect(paging.pageInput({ search: "a" }, null)).toEqual({
      search: "a",
      offset: 0,
      limit: 50,
    });
    expect(paging.pageInput({ search: "a" }, 100)).toEqual({
      search: "a",
      offset: 100,
      limit: 50,
    });
  });

  test("should take 200 rows a page by default and for a size below one", () => {
    expect(
      offsetPaging<ContactInput, Contact>().pageInput({ search: "" }, null)
        .limit
    ).toBe(200);
    expect(
      offsetPaging<ContactInput, Contact>(0).pageInput({ search: "" }, null)
        .limit
    ).toBe(200);
    expect(
      offsetPaging<ContactInput, Contact>(Number.NaN).pageInput(
        { search: "" },
        null
      ).limit
    ).toBe(200);
    expect(
      offsetPaging<ContactInput, Contact>(2.7).pageInput({ search: "" }, null)
        .limit
    ).toBe(2);
  });

  test("should go on past a count that stopped, until an empty page (8.5)", () => {
    const paging = offsetPaging<ContactInput, Contact>(2);
    const capped = { total: 2, isTotalCapped: true };
    expect(paging.readPage({ rows: contacts(3, 2), ...capped }, 2)).toEqual({
      rows: contacts(3, 2),
      ...capped,
      next: 4,
    });
    expect(paging.readPage({ rows: [], ...capped }, 4).next).toBeNull();
  });

  test("should end the list at the count or at an empty page", () => {
    const paging = offsetPaging<ContactInput, Contact>(2);
    expect(paging.readPage({ rows: contacts(1, 2), total: 5 }, 0)).toEqual({
      rows: contacts(1, 2),
      total: 5,
      next: 2,
    });
    expect(
      paging.readPage({ rows: contacts(5, 1), total: 5 }, 4).next
    ).toBeNull();
    expect(paging.readPage({ rows: [], total: 5 }, 2).next).toBeNull();
  });
});
