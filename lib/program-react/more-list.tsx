import { totalText } from "@handijitcom/app-kit";
import { MoreRows } from "@handijitcom/app-kit/react";
import { useState } from "react";
import type { ReactElement } from "react";

import { useEngine } from "./engine/engine-provider";
import { useLoad } from "./use-load";

type Input = Readonly<Record<string, unknown>>;
/** A list as it is on the screen: the rows read so far of the `total` there are. */
type ListedRows<Row> = {
  readonly rows: readonly Row[];
  readonly total: number;
  /** The count stopped at its limit: there are more ("10.000+"). */
  readonly isTotalCapped?: boolean;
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

/** The rows a list reads at a time. */
const LIST_ROWS = 200;

/** A list's rows from the first on, page by page, until there are `most` of them. */
const readPages = async <Row, Extra>(
  call: <T>(channel: string, input?: unknown) => Promise<T>,
  channel: string,
  input: Input,
  most: number
): Promise<ListedRows<Row> & Extra & { readonly hasMore: boolean }> => {
  const rows: Row[] = [];
  let place: Input = {};
  for (;;) {
    const page = await call<Answer<Row> & Extra>(channel, {
      ...input,
      ...place,
      limit: LIST_ROWS,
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
  (await readPages<Row, unknown>(call, channel, input, Infinity)).rows;

/**
 * A list that grows (8.15): its first 200 rows, and 200 more with each `more`. A reload keeps what is
 * on the screen; another channel or input (a tab, a search) starts over. `keys` read it again.
 * A null `channel` reads nothing (a tab that is no list).
 */
const useMoreList = <Row, Extra = unknown>(
  channel: string | null,
  input: Input = {},
  keys: readonly unknown[] = []
): MoreList<Row, Extra> => {
  const { call } = useEngine();
  const question = JSON.stringify([channel, input]);
  const [asked, setAsked] = useState({ question, most: LIST_ROWS });
  const most = asked.question === question ? asked.most : LIST_ROWS;
  const load = useLoad(
    async () =>
      channel === null
        ? null
        : {
            channel,
            page: await readPages<Row, Extra>(call, channel, input, most),
          },
    [question, most, ...keys]
  );
  // The rows of another channel (the tab before) are not drawn with this one's columns.
  const data = load.data?.channel === channel ? load.data.page : null;
  return {
    ...load,
    data,
    ...(data?.hasMore === true
      ? { more: () => setAsked({ question, most: most + LIST_ROWS }) }
      : {}),
  };
};

/**
 * The line under a list (8.15): "640 müşteri", or "640 müşteri, ilk 200 satır" with "Daha fazla
 * göster". A `ListPage`'s `footer.count`, a `TableCard`'s `footer`.
 */
const ListCount = ({
  list: { data, more },
  noun,
}: {
  readonly list: Pick<MoreList<unknown>, "data" | "more">;
  /** What is counted, in the user's word ("müşteri"). */
  readonly noun: string;
}): ReactElement | null =>
  data === null ? null : (
    <MoreRows onMore={more}>
      {`${totalText(data)} ${noun}${
        data.rows.length < data.total
          ? `, ilk ${String(data.rows.length)} satır`
          : ""
      }`}
    </MoreRows>
  );

export type { ListedRows, MoreList };
export { LIST_ROWS, ListCount, readAll, useMoreList };
