import type { DataBus, DataBusOptions } from "@handijitcom/app-kit";
import { createDataBus, DEFAULT_LABELS } from "@handijitcom/app-kit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** The program's channels: what each takes and answers. */
type ChannelMap = { [channel: string]: { input: unknown; output: unknown } };

/** A channel's input. */
type InputOf<Map extends ChannelMap, C extends keyof Map> = Map[C]["input"];
/** A channel's answer. */
type OutputOf<Map extends ChannelMap, C extends keyof Map> = Map[C]["output"];

/** A query's arguments: none for a channel without input, else the input or null (skip). */
type QueryArgs<Map extends ChannelMap, C extends keyof Map> = [
  InputOf<Map, C>,
] extends [undefined]
  ? []
  : [input: InputOf<Map, C> | null];

/** A call's arguments: none for a channel without input, else the input. */
type CallArgs<Map extends ChannelMap, C extends keyof Map> = [
  InputOf<Map, C>,
] extends [undefined]
  ? []
  : [input: InputOf<Map, C>];

/** A query's state. */
type Query<Output> = {
  /** The last answer; kept on screen while the next one loads. */
  data: Output | undefined;
  /** Why the last call failed, for the user. */
  error: string | null;
  /** The first answer is loading (nothing to show yet). */
  isLoading: boolean;
  /** A reload runs over data that is already on screen. */
  isRefreshing: boolean;
  /** Reads again. */
  reload: () => void;
};

/** A write's state. */
type Action<Args extends unknown[], Output> = {
  /** Calls the channel, then tells the screens what changed. Rejects as the call does. */
  run: (...args: Args) => Promise<Output>;
  /** A call is running. */
  isRunning: boolean;
};

/** One page of a paged channel. */
type Page<Row, Cursor> = {
  /** The page's rows. */
  rows: readonly Row[];
  /** The cursor of the next page, or null at the end. */
  next: Cursor | null;
  /** Every row there is, when the channel counts them. */
  total?: number;
  /** 8.5: there are more than `total`: the channel's count stopped there. */
  isTotalCapped?: boolean;
};

/** How a channel is paged. Keep it stable: a module constant or a `useMemo`. */
type Paging<Input, Output, Row, Cursor> = {
  /** The input of a page: the filter and the cursor (null for the first page). */
  pageInput: (input: Input, cursor: Cursor | null) => Input;
  /** The page an answer holds; `loaded` rows came before it. */
  readPage: (output: Output, loaded: number) => Page<Row, Cursor>;
};

/** A paged query's state. */
type PagedQuery<Row, Output = unknown> = {
  /**
   * The first page's whole answer, for what the channel sends beside its rows (the filter's
   * choices); undefined until it answers.
   */
  data: Output | undefined;
  /** Every row loaded so far, in order. */
  rows: readonly Row[];
  /** Every row there is, when counted. */
  total: number | undefined;
  /** 8.5: there are more than `total` (pass to `VirtualTable`'s `isTotalCapped`). */
  isTotalCapped: boolean;
  /** More rows follow (pass to `VirtualTable`'s `hasMore`). */
  hasMore: boolean;
  /** The first page has answered at least once. */
  hasData: boolean;
  /** The first page is loading. */
  isLoading: boolean;
  /** The first page reloads over rows already on screen. */
  isRefreshing: boolean;
  /** A further page is loading. */
  isLoadingMore: boolean;
  /** Why the first page failed. */
  error: string | null;
  /** Why the last further page failed (`loadMore` tries it again). */
  moreError: string | null;
  /** Starts over from the first page. */
  reload: () => void;
  /** Asks for the next page (pass to `VirtualTable`'s `onEndReached`). */
  loadMore: () => void;
};

type DataHooksOptions = {
  /** Calls a channel in main: `(channel, input) => desktop.invoke(channel, input)`. */
  invoke: (channel: string, input: unknown) => Promise<unknown>;
  /** Areas and dependencies of the channels, or a bus of the program's own. */
  bus?: DataBus | DataBusOptions;
  /**
   * Called once, when the first query subscribes: connect the bus to main's change events
   * (`desktop.on("data:changed", bus.reloadAll)`).
   */
  connect?: (bus: DataBus) => void;
  /** The text a failure shows the user (default its message, else a Turkish fallback). */
  messageOf?: (error: unknown) => string;
};

/** The data hooks of a program, typed by its channels. */
type DataHooks<Map extends ChannelMap> = {
  /** Reads a channel and keeps it fresh. */
  useQuery: <C extends keyof Map & string>(
    channel: C,
    ...args: QueryArgs<Map, C>
  ) => Query<OutputOf<Map, C>>;
  /** A channel that writes: after it answers, the areas it touched read again. */
  useAction: <C extends keyof Map & string>(
    channel: C,
    touches?: readonly string[]
  ) => Action<CallArgs<Map, C>, OutputOf<Map, C>>;
  /** A paged channel: a live first page, further pages on demand. */
  usePagedQuery: <C extends keyof Map & string, Row, Cursor>(
    channel: C,
    input: InputOf<Map, C> | null,
    paging: Paging<InputOf<Map, C>, OutputOf<Map, C>, Row, Cursor>
  ) => PagedQuery<Row, OutputOf<Map, C>>;
  /** One call without state, for event handlers (a barcode lookup). */
  call: <C extends keyof Map & string>(
    channel: C,
    ...args: CallArgs<Map, C>
  ) => Promise<OutputOf<Map, C>>;
  /** Every query of a matching area reads again. */
  invalidate: (...areas: string[]) => void;
  /** Every query reads again. */
  reloadAll: () => void;
  /** The bus the hooks listen to. */
  bus: DataBus;
};

const isBus = (value: DataBus | DataBusOptions): value is DataBus =>
  "subscribe" in value && typeof value.subscribe === "function";

const defaultMessageOf = (error: unknown): string => {
  if (error instanceof Error && error.message !== "") return error.message;
  if (typeof error === "string" && error !== "") return error;
  return DEFAULT_LABELS.errors.unexpected;
};

type QueryState<Output> = {
  data: Output | undefined;
  error: string | null;
  loadedKey: string | null;
};

/**
 * The data hooks of a program over its bridge to main. Screens refresh after a write without
 * knowing who reads what: a write names the areas it touched, and every query whose channel
 * depends on one of them reads again. The previous answer stays on screen while the next one
 * loads, so lists do not flash empty when a filter changes; a `null` input skips the call and
 * drops what was read, so a record screen that goes to "new" never shows the record.
 */
const createDataHooks = <Map extends ChannelMap>({
  invoke,
  bus: busOrOptions = {},
  connect,
  messageOf = defaultMessageOf,
}: DataHooksOptions): DataHooks<Map> => {
  const bus = isBus(busOrOptions) ? busOrOptions : createDataBus(busOrOptions);
  let isConnected = false;
  const connectOnce = (): void => {
    if (isConnected) return;
    isConnected = true;
    connect?.(bus);
  };

  const call = <C extends keyof Map & string>(
    channel: C,
    ...args: CallArgs<Map, C>
  ): Promise<OutputOf<Map, C>> =>
    invoke(channel, args[0]) as Promise<OutputOf<Map, C>>;

  const useQuery = <C extends keyof Map & string>(
    channel: C,
    ...args: QueryArgs<Map, C>
  ): Query<OutputOf<Map, C>> => {
    const input = args[0];
    const skip = input === null;
    const key = JSON.stringify(input ?? null);
    // The input as last seen with this content: a new object with the same content must not
    // read again (React's "adjust state while rendering" pattern keeps it without a ref).
    const [stable, setStable] = useState({ key, input });
    if (stable.key !== key) setStable({ key, input });
    const stableInput = stable.key === key ? stable.input : input;
    const [state, setState] = useState<QueryState<OutputOf<Map, C>>>({
      data: undefined,
      error: null,
      loadedKey: null,
    });
    const [version, setVersion] = useState(0);
    const latest = useRef(0);
    // The channel belongs to the key: another channel with the same input is another answer.
    const requestKey = `${channel}\u0000${key}#${String(version)}`;

    if (skip && (state.data !== undefined || state.error !== null)) {
      setState({ data: undefined, error: null, loadedKey: null });
    }

    useEffect(() => {
      connectOnce();
      return bus.subscribe(channel, () => setVersion((value) => value + 1));
    }, [channel]);

    useEffect(() => {
      if (stableInput === null) return undefined;
      const callId = latest.current + 1;
      latest.current = callId;
      invoke(channel, stableInput).then(
        (data) => {
          if (latest.current === callId) {
            setState({
              data: data as OutputOf<Map, C>,
              error: null,
              loadedKey: requestKey,
            });
          }
        },
        (error: unknown) => {
          if (latest.current === callId) {
            setState((previous) => ({
              data: previous.data,
              error: messageOf(error),
              loadedKey: requestKey,
            }));
          }
        }
      );
      // An answer still on its way belongs to an input (or a screen) that is gone.
      return () => {
        latest.current += 1;
      };
    }, [channel, stableInput, requestKey]);

    const isPending = !skip && state.loadedKey !== requestKey;
    const reload = useCallback(() => setVersion((value) => value + 1), []);
    return {
      data: state.data,
      error: state.error,
      isLoading: isPending && state.data === undefined,
      isRefreshing: isPending && state.data !== undefined,
      reload,
    };
  };

  const useAction = <C extends keyof Map & string>(
    channel: C,
    touches: readonly string[] = [bus.areaOf(channel)]
  ): Action<CallArgs<Map, C>, OutputOf<Map, C>> => {
    // A count, not a flag: the first of two overlapping calls must not say "done" for both.
    const [running, setRunning] = useState(0);
    const touchKey = touches.join(",");
    const run = useCallback(
      async (...args: CallArgs<Map, C>): Promise<OutputOf<Map, C>> => {
        setRunning((count) => count + 1);
        try {
          const result = await call(channel, ...args);
          bus.invalidate(...touchKey.split(","));
          return result;
        } finally {
          setRunning((count) => count - 1);
        }
      },
      [channel, touchKey]
    );
    return { run, isRunning: running > 0 };
  };

  type MoreState<Output, Row, Cursor> = {
    base: Output | undefined;
    rows: readonly Row[];
    next: Cursor | null;
    error: string | null;
  };

  const usePagedQuery = <C extends keyof Map & string, Row, Cursor>(
    channel: C,
    input: InputOf<Map, C> | null,
    paging: Paging<InputOf<Map, C>, OutputOf<Map, C>, Row, Cursor>
  ): PagedQuery<Row, OutputOf<Map, C>> => {
    const firstInput = input === null ? null : paging.pageInput(input, null);
    const first = (
      useQuery as unknown as (
        name: C,
        value: InputOf<Map, C> | null
      ) => Query<OutputOf<Map, C>>
    )(channel, firstInput);
    const base = first.data;
    const firstPage = useMemo(
      () => (base === undefined ? undefined : paging.readPage(base, 0)),
      [base, paging]
    );
    const [more, setMore] = useState<MoreState<OutputOf<Map, C>, Row, Cursor>>({
      base: undefined,
      rows: [],
      next: null,
      error: null,
    });
    const [isLoadingMore, setLoadingMore] = useState(false);
    const isFetching = useRef(false);

    // Further pages belong to the first page they continued: a reload or a new filter starts
    // the list over instead of mixing old and new rows.
    const extra = more.base !== undefined && more.base === base ? more : null;
    const rows = useMemo(
      () => [...(firstPage?.rows ?? []), ...(extra?.rows ?? [])],
      [firstPage, extra]
    );
    const next = extra === null ? (firstPage?.next ?? null) : extra.next;

    const loadMore = useCallback(() => {
      if (
        isFetching.current ||
        input === null ||
        base === undefined ||
        next === null
      )
        return;
      isFetching.current = true;
      setLoadingMore(true);
      const loaded = rows.length;
      call(channel, ...([paging.pageInput(input, next)] as CallArgs<Map, C>))
        .then(
          (output) => {
            const page = paging.readPage(output, loaded);
            setMore((previous) => ({
              base,
              rows: [
                ...(previous.base === base ? previous.rows : []),
                ...page.rows,
              ],
              next: page.next,
              error: null,
            }));
          },
          (error: unknown) => {
            setMore((previous) => ({
              base,
              rows: previous.base === base ? previous.rows : [],
              next,
              error: messageOf(error),
            }));
          }
        )
        .finally(() => {
          isFetching.current = false;
          setLoadingMore(false);
        });
    }, [channel, input, base, next, rows.length, paging]);

    return {
      data: base,
      rows,
      total: firstPage?.total,
      isTotalCapped: firstPage?.isTotalCapped === true,
      hasMore: next !== null,
      hasData: base !== undefined,
      isLoading: first.isLoading,
      isRefreshing: first.isRefreshing,
      isLoadingMore,
      error: first.error,
      moreError: extra?.error ?? null,
      reload: first.reload,
      loadMore,
    };
  };

  return {
    useQuery,
    useAction,
    usePagedQuery,
    call,
    invalidate: bus.invalidate,
    reloadAll: bus.reloadAll,
    bus,
  };
};

/**
 * Offset paging of a channel that takes `offset` and `limit` (written over the input) and
 * answers `{ rows, total }` (8.5: `isTotalCapped` where its count stopped). Make it once, at module level:
 * `const CONTACT_PAGES = offsetPaging<ContactListInput, Contact>(200)`.
 */
const offsetPaging = <Input extends object, Row>(
  pageSize = 200
): Paging<
  Input,
  {
    readonly rows: readonly Row[];
    readonly total: number;
    readonly isTotalCapped?: boolean;
  },
  Row,
  number
> => {
  const limit = pageSize >= 1 ? Math.floor(pageSize) : 200;
  return {
    pageInput: (input, cursor) =>
      ({ ...input, offset: cursor ?? 0, limit }) as Input,
    readPage: (output, loaded) => {
      const end = loaded + output.rows.length;
      const isCapped = output.isTotalCapped === true;
      return {
        rows: output.rows,
        total: output.total,
        ...(isCapped ? { isTotalCapped: true } : {}),
        // An empty page ends the list even when the count says otherwise (rows deleted since); a
        // count that stopped does not say where the list ends.
        next:
          output.rows.length > 0 && (isCapped || end < output.total)
            ? end
            : null,
      };
    },
  };
};

export type {
  Action,
  CallArgs,
  ChannelMap,
  DataHooks,
  DataHooksOptions,
  InputOf,
  OutputOf,
  Page,
  PagedQuery,
  Paging,
  Query,
  QueryArgs,
};
export { createDataHooks, offsetPaging };
