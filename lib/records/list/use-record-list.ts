import { messageOf } from "@handijitcom/app-kit";
import { LIST_COUNT_LIMIT } from "@handijitcom/engine-kit";
import { DataRoundContext, useTabState } from "@handijitcom/app-kit/react";
import { useCallback, useContext, useEffect, useRef, useState } from "react";

import type { RecordRow } from "../client";
import type { FilterValue, RecordClient, RecordQuery } from "../definition";

/** Which rows a list reads: the live ones, or the Trash. */
type DeletedView = "exclude" | "only";

/** The filters of a list by their id; a filter left out is off. */
type FilterValues = Readonly<Record<string, FilterValue>>;

/** The query a list screen holds: its search text, filters, sort and view. */
type ListQuery = {
  search: string;
  filters: FilterValues;
  sort: { field: string; direction: "asc" | "desc" };
  deleted: DeletedView;
};

type RecordListOptions = {
  client: Pick<RecordClient, "list">;
  /** Tells the list that rows changed elsewhere (another window, an import); returns the unsubscribe. */
  subscribe?: (listener: () => void) => () => void;
  /** A new value reads the list again (rows changed by the program's own action). */
  revision?: number;
  initial: ListQuery;
  /**
   * 8.34: keeps what the list was left at (its search, filters, sort) in the open tab under this name, for
   * a tab whose screen is no longer kept; one of its own on the screen.
   */
  keepAs?: string;
  /** Rows per page. Default 100. */
  pageSize?: number;
  /** How long typing pauses before the search runs. Default 120 ms (the answer's budget is 50 ms). */
  searchDelayMs?: number;
};

/** A record list's rows and the means to change what it shows. */
type RecordList = {
  query: ListQuery;
  /** The query main was last asked (the search after its pause). */
  sent: RecordQuery;
  setSearch: (search: string) => void;
  setFilter: (id: string, value: FilterValue | null) => void;
  clearFilters: () => void;
  setSort: (sort: ListQuery["sort"]) => void;
  setDeleted: (deleted: DeletedView) => void;
  rows: readonly RecordRow[];
  total: number | undefined;
  /** 8.5: there are more than `total`: the count of a searched or filtered list stops at 10,000. */
  isTotalCapped: boolean;
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
  loadMore: () => void;
  reload: () => void;
  /** Takes rows off the screen at once (a delete before main answers); returns the put back. */
  hide: (ids: readonly string[]) => () => void;
  /** Puts a saved row in place (or first, when it is new), without a reload. */
  put: (row: RecordRow, isNew?: boolean) => void;
};

const toSent = (query: ListQuery, search: string): RecordQuery => ({
  search: search.trim() === "" ? undefined : search.trim(),
  filters: query.filters,
  sort: query.sort,
  deleted: query.deleted,
});

type RecordPageAnswer = Awaited<ReturnType<RecordClient["list"]>>;

/** The first page, and the ones after it until `most` rows are there. */
const readRows = async (
  client: Pick<RecordClient, "list">,
  query: Omit<Parameters<RecordClient["list"]>[0], "cursor">,
  most: number
): Promise<RecordPageAnswer> => {
  const first = await client.list({ ...query, cursor: null });
  const rows = [...first.rows];
  let { nextCursor } = first;
  while (nextCursor !== null && rows.length < most) {
    const page = await client.list({ ...query, cursor: nextCursor });
    rows.push(...page.rows);
    ({ nextCursor } = page);
  }
  return { ...first, rows, nextCursor };
};

/**
 * The list of a record screen: the first page as soon as the query changes (the search after a
 * short pause), the next one as the table nears its end (keyset cursor), a stale answer dropped,
 * and rows taken off or put in place at once so the screen answers before main does.
 */
const useRecordList = ({
  client,
  subscribe,
  revision: own = 0,
  initial,
  keepAs,
  pageSize = 100,
  searchDelayMs = 120,
}: RecordListOptions): RecordList => {
  const round = useContext(DataRoundContext);
  const revision = `${String(own)}.${String(round)}`;
  const [query, setQuery] = useTabState(keepAs ?? null, initial);
  const [search, setSearchNow] = useState(query.search);
  const [rows, setRows] = useState<readonly RecordRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [isTotalCapped, setTotalCapped] = useState(false);
  // What the list opened on (a card's own records) is no filter of the person's: counted whole.
  const [start] = useState(() => JSON.stringify(initial.filters));
  /** How many rows of which query are on screen: read again, the list is as long as it was. */
  const shownRows = useRef({ key: "", count: 0 });
  /** The query whose first page last answered (rows or a failure). */
  const [answered, setAnswered] = useState<string | null>(null);
  const [failure, setFailure] = useState<{
    token: string;
    message: string;
  } | null>(null);
  const [isPaging, setPaging] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [generation, setGeneration] = useState(0);
  const call = useRef(0);
  const latest = useRef({ client, subscribe });
  useEffect(() => {
    latest.current = { client, subscribe };
  });

  // The search runs once typing pauses; the other parts of the query at once.
  useEffect(() => {
    if (query.search === search) return undefined;
    const timer = setTimeout(() => {
      setSearchNow(query.search);
    }, searchDelayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [query.search, search, searchDelayMs]);

  const sent = toSent(query, search);
  const key = JSON.stringify(sent);
  const countLimit =
    sent.search !== undefined || JSON.stringify(query.filters) !== start
      ? LIST_COUNT_LIMIT
      : undefined;
  /** The first page this query, page size and reload ask for: loading until it answers. */
  const token = `${key}|${String(pageSize)}|${String(generation)}|${revision}`;
  const isLoading = answered !== token || isPaging;
  const error = failure?.token === token ? failure.message : null;

  useEffect(() => {
    call.current += 1;
    const mine = call.current;
    const asked = `${key}|${String(pageSize)}|${String(generation)}|${revision}`;
    const { count, key: before } = shownRows.current;
    readRows(
      latest.current.client,
      {
        ...(JSON.parse(key) as RecordQuery),
        limit: pageSize,
        ...(countLimit === undefined ? {} : { countLimit }),
      },
      before === key ? count : 0
    )
      .then((page) => {
        if (mine !== call.current) return;
        shownRows.current = { key, count: page.rows.length };
        setRows(page.rows as readonly RecordRow[]);
        setNext(page.nextCursor);
        setTotal(page.total);
        setTotalCapped(page.isTotalCapped === true);
        setHidden(new Set());
        setFailure(null);
        setPaging(false);
        setAnswered(asked);
      })
      .catch((cause: unknown) => {
        if (mine !== call.current) return;
        // Rows of another query must not stand under the new one: the failure shows instead.
        setRows([]);
        setNext(null);
        setTotal(undefined);
        setFailure({ token: asked, message: messageOf(cause) });
        setPaging(false);
        setAnswered(asked);
      });
  }, [key, countLimit, pageSize, generation, revision]);

  // Rows changed elsewhere (another window, an import): read again.
  useEffect(
    () =>
      latest.current.subscribe?.(() => {
        setGeneration((value) => value + 1);
      }),
    []
  );

  const loadMore = useCallback((): void => {
    if (next === null || isLoading) return;
    call.current += 1;
    const mine = call.current;
    setPaging(true);
    latest.current.client
      .list({
        ...(JSON.parse(key) as RecordQuery),
        cursor: next,
        limit: pageSize,
        ...(countLimit === undefined ? {} : { countLimit }),
      })
      .then((page) => {
        if (mine !== call.current) return;
        shownRows.current.count += page.rows.length;
        setRows((before) => [
          ...before,
          ...(page.rows as readonly RecordRow[]),
        ]);
        setNext(page.nextCursor);
        setTotal(page.total);
        setTotalCapped(page.isTotalCapped === true);
        setFailure(null);
      })
      .catch((cause: unknown) => {
        if (mine === call.current)
          setFailure({ token, message: messageOf(cause) });
      })
      .finally(() => {
        if (mine === call.current) setPaging(false);
      });
  }, [next, isLoading, key, countLimit, pageSize, token]);

  const hide = useCallback((ids: readonly string[]): (() => void) => {
    setHidden((before) => new Set([...before, ...ids]));
    return () => {
      setHidden((before) => {
        const after = new Set(before);
        for (const id of ids) after.delete(id);
        return after;
      });
    };
  }, []);

  const put = useCallback((row: RecordRow, isNew = false): void => {
    setRows((before) =>
      before.some((item) => item.id === row.id)
        ? before.map((item) => (item.id === row.id ? row : item))
        : [row, ...before]
    );
    if (isNew) setTotal((count) => (count === undefined ? count : count + 1));
  }, []);

  const shown =
    hidden.size === 0 ? rows : rows.filter((row) => !hidden.has(row.id));
  return {
    query,
    sent,
    setSearch: (text) => setQuery((before) => ({ ...before, search: text })),
    setFilter: (id, value) =>
      setQuery((before) => {
        const filters = { ...before.filters };
        if (value === null) delete filters[id];
        else filters[id] = value;
        return { ...before, filters };
      }),
    clearFilters: () => {
      setQuery((before) => ({ ...before, search: "", filters: {} }));
      setSearchNow("");
    },
    setSort: (sort) => setQuery((before) => ({ ...before, sort })),
    setDeleted: (deleted) => setQuery((before) => ({ ...before, deleted })),
    rows: shown,
    total:
      total === undefined ? undefined : total - (rows.length - shown.length),
    isTotalCapped,
    hasMore: next !== null,
    isLoading,
    error,
    loadMore,
    reload: () => setGeneration((value) => value + 1),
    hide,
    put,
  };
};

export type {
  DeletedView,
  FilterValues,
  ListQuery,
  RecordList,
  RecordListOptions,
};
export { useRecordList };
