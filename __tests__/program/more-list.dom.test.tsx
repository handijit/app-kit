import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";

import {
  ListCount,
  readAll,
  useEngine,
  useMoreList,
} from "../../lib/program-react";
import { programWith, renderEngine } from "./engine-support";

type Ask = {
  readonly limit: number;
  readonly offset?: number;
  readonly cursor?: string;
  readonly tab?: string;
};

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};
const press = async (name: string): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};

const LONG = Array.from({ length: 232 }, (_, at) => at);
/** A channel of an engine's own, read by offset. */
const byOffset = (input: unknown) => {
  const { limit, offset = 0 } = input as Ask;
  return { rows: LONG.slice(offset, offset + limit), total: LONG.length };
};
/** A record's list, read by cursor. */
const byCursor = (input: unknown) => {
  const { limit, cursor } = input as Ask;
  const next = Number(cursor ?? 0) + limit;
  return {
    rows: LONG.slice(next - limit, next),
    total: LONG.length,
    nextCursor: next < LONG.length ? String(next) : null,
    held: 7,
  };
};

const List = (): ReactElement => {
  const { call } = useEngine();
  const [tab, setTab] = useState("one");
  const [all, setAll] = useState(0);
  const list = useMoreList<number, { readonly held?: number }>("till.list", {
    tab,
  });
  return (
    <>
      <output>{list.data?.rows.at(-1)}</output>
      <p>{`held ${String(list.data?.held)}`}</p>
      <ListCount list={list} />
      <button onClick={list.reload}>reload</button>
      <button onClick={() => setTab("two")}>tab</button>
      <button
        onClick={() =>
          void readAll<number>(call, "till.list").then((rows) =>
            setAll(rows.length)
          )
        }
      >
        all
      </button>
      <p>{`all ${String(all)}`}</p>
    </>
  );
};
const setup = async (answer: unknown) => {
  const program = programWith({ "till.list": answer });
  renderEngine(program, <List />);
  expect(screen.queryByText(/kayıt/)).toBeNull();
  await settle();
  return program;
};
const last = (): string | null => screen.getByRole("status").textContent;

describe("useMoreList and ListCount", () => {
  test.each([
    ["by offset", byOffset],
    ["by cursor", byCursor],
  ])("should bring the rest of a list read %s", async (_name, answer) => {
    await setup(answer);
    expect(screen.getByText("232 kayıttan ilk 100 tanesi")).toBeTruthy();
    expect(last()).toBe("99");
    await press("Daha fazla göster");
    expect(screen.getByText("232 kayıttan ilk 200 tanesi")).toBeTruthy();
    await press("Daha fazla göster");
    expect(last()).toBe("231");
    expect(screen.getByText("232 kayıt")).toBeTruthy();
    expect(screen.queryByText("Daha fazla göster")).toBeNull();
    await press("all");
    expect(screen.getByText("all 232")).toBeTruthy();
  });

  test("should keep what is on the screen over a reload, and start over with another question", async () => {
    const program = await setup(byCursor);
    expect(screen.getByText("held 7")).toBeTruthy();
    await press("Daha fazla göster");
    await press("reload");
    expect(last()).toBe("199");
    await press("tab");
    expect(last()).toBe("99");
    expect(program.inputs("till.list").at(-1)).toEqual({
      tab: "two",
      limit: 100,
    });
  });

  test("should read a page of the size asked for", async () => {
    const Few = (): ReactElement => {
      const list = useMoreList<number>("till.list", {}, [], { pageSize: 20 });
      return <ListCount list={list} />;
    };
    const program = programWith({ "till.list": byOffset });
    renderEngine(program, <Few />);
    await settle();
    await press("Daha fazla göster");
    expect(screen.getByText("232 kayıttan ilk 40 tanesi")).toBeTruthy();
    expect(program.inputs("till.list").at(-1)).toEqual({
      limit: 20,
      offset: 20,
    });
  });

  test("should not draw the rows of the channel before", async () => {
    const Tabs = (): ReactElement => {
      const [channel, setChannel] = useState("till.list");
      const { data } = useMoreList<number>(channel);
      return (
        <>
          <p>{data === null ? "none" : `${channel} ${String(data.total)}`}</p>
          <button onClick={() => setChannel("party.list")}>next</button>
        </>
      );
    };
    renderEngine(
      programWith({
        "till.list": { rows: [1], total: 1 },
        "party.list": { rows: [], total: 0 },
      }),
      <Tabs />
    );
    await settle();
    expect(screen.getByText("till.list 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(screen.getByText("none")).toBeTruthy();
    await settle();
    expect(screen.getByText("party.list 0")).toBeTruthy();
  });

  test("should read nothing without a channel", async () => {
    const None = (): ReactElement => {
      const { data, isLoading } = useMoreList(null);
      return <p>{`${String(data)} ${String(isLoading)}`}</p>;
    };
    renderEngine(programWith({}), <None />);
    await settle();
    expect(screen.getByText("null false")).toBeTruthy();
  });

  // Rows deleted meanwhile, or a channel that counts what it does not give.
  test("should stop at an empty page, whatever the total says", async () => {
    await setup((input: unknown) => ({
      rows: (input as Ask).offset === undefined ? LONG.slice(0, 100) : [],
      total: 232,
    }));
    await press("Daha fazla göster");
    expect(last()).toBe("99");
    expect(screen.queryByText("Daha fazla göster")).toBeNull();
  });
});
