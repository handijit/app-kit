import { totalText } from "@handijitcom/app-kit";
import { MoreRows } from "@handijitcom/app-kit/react";
import { formatNumber } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { useEngine } from "./engine/engine-provider";
import { useKeptRows } from "./kept-rows";
import { useLoad } from "./use-load";

type Input = Readonly<Record<string, unknown>>;
/** A list as it is on the screen: the rows read so far of the `total` there are. */
type ListedRows<Row> = {
  readonly rows: readonly Row[];
  readonly total: number;
  /** The count stopped at its limit: there are more ("10.000+"). */
  readonly isTotalCapped?: boolean;
  /** 8.22: how many of the rows the answer no longer has: written in their cell, they stay in their place. */
  readonly kept?: number;
};
/** A record's list names the next page by a cursor; a channel of your own is asked by `offset`. */
type Answer<Row> = ListedRows<Row> & { readonly nextCursor?: string | null };

type MoreList<Row, Extra = unknown> = {
  /** The rows, and what else the channel answered; null until the first answer. */
  readonly data: (ListedRows<Row> & Extra) | null;
  readonly error: string | null;
  readonly isLoading: boolean;
  /** Reads again as many rows as are on the screen. */
  readonly reload: () => void;
  /** Reads one page more; absent once every row is on the screen. */
  readonly more?: () => void;
};

/** The rows a list shows at first, and brings with each "Daha fazla göster". */
const LIST_ROWS = 100;
/** The rows `readAll` reads at a time. */
const READ_ROWS = 200;

/** A list's rows from the first on, page by page, until there are `most` of them. */
const readPages = async <Row, Extra>(
  call: <T>(channel: string, input?: unknown) => Promise<T>,
  channel: string,
  input: Input,
  size: number,
  most = size
): Promise<ListedRows<Row> & Extra & { readonly hasMore: boolean }> => {
  const rows: Row[] = [];
  let place: Input = {};
  for (;;) {
    const page = await call<Answer<Row> & Extra>(channel, {
      ...input,
      ...place,
      limit: size,
    });
    rows.push(...page.rows);
    const { nextCursor } = page;
    const hasMore =
      page.rows.length > 0 &&
      (nextCursor === undefined
        ? rows.length < page.total
        : nextCursor !== null);
    if (!hasMore || rows.length >= most) return { ...page, rows, hasMore };
    place =
      nextCursor === undefined
        ? { offset: rows.length }
        : { cursor: nextCursor };
  }
};

/**
 * Every row of a list (8.15): for a choice, a name or an act over all of them, never for a table.
 * `call` is `useEngine().call`; the channel takes `limit` with `cursor` or `offset`.
 */
const readAll = async <Row,>(
  call: <T>(channel: string, input?: unknown) => Promise<T>,
  channel: string,
  input: Input = {}
): Promise<readonly Row[]> =>
  (await readPages<Row, unknown>(call, channel, input, READ_ROWS, Infinity))
    .rows;

/**
 * A list that grows (8.15): its first `pageSize` rows (100), and as many more with each `more`. A reload keeps what is
 * on the screen; another channel or input (a tab, a search) starts over. `keys` read it again.
 * A null `channel` reads nothing (a tab that is no list). A row that no longer fits the input by what
 * was written in its cell (`useProgramRecordCells`) stays in its place until the input changes or the
 * list is opened anew (8.22); `total` never counts it.
 */
const useMoreList = <Row, Extra = unknown>(
  channel: string | null,
  input: Input = {},
  keys: readonly unknown[] = [],
  { pageSize = LIST_ROWS }: { readonly pageSize?: number } = {}
): MoreList<Row, Extra> => {
  const { call } = useEngine();
  const question = JSON.stringify([channel, input]);
  const [asked, setAsked] = useState({ question, most: pageSize });
  const withKept = useKeptRows(question);
  const most = asked.question === question ? asked.most : pageSize;
  const load = useLoad(
    async () =>
      channel === null
        ? null
        : {
            channel,
            page: await withKept(() =>
              readPages<Row, Extra>(call, channel, input, pageSize, most)
            ),
          },
    [question, pageSize, most, ...keys]
  );
  // The rows of another channel (the tab before) are not drawn with this one's columns.
  const data = load.data?.channel === channel ? load.data.page : null;
  return {
    ...load,
    data,
    ...(data?.hasMore === true
      ? { more: () => setAsked({ question, most: most + pageSize }) }
      : {}),
  };
};

/** The rows on the screen that `total` counts. */
const answeredCount = ({ kept = 0, rows }: ListedRows<unknown>): number =>
  rows.length - kept;

/** How much of a list is on the screen. */
const shownText = (shown: number, total: string): string =>
  `${total} kayıttan ilk ${formatNumber(shown)} tanesi`;

/**
 * The line under a list (8.15): "232 kayıttan ilk 100 tanesi" with "Daha fazla göster", then
 * "232 kayıt": the same words in every program. A `ListPage`'s `footer.count`, a `TableCard`'s `footer`.
 */
const ListCount = ({
  list: { data, more },
}: {
  readonly list: Pick<MoreList<unknown>, "data" | "more">;
  /** @deprecated 8.15.1: not drawn; every program counts "kayıt". */
  readonly noun?: string;
}): ReactElement | null =>
  data === null ? null : (
    <MoreRows onMore={more}>
      {answeredCount(data) < data.total
        ? shownText(answeredCount(data), totalText(data))
        : `${totalText(data)} kayıt`}
    </MoreRows>
  );

export type { ListedRows, MoreList };
export { answeredCount, LIST_ROWS, ListCount, readAll, shownText, useMoreList };
