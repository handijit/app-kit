import { DataTable } from "@handijitcom/ui";
import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";

import {
  ListCount,
  RecordListSettings,
  useMoreList,
  useProgramRecordCells,
} from "../../lib/program-react";
import type { RecordRow } from "../../lib/records";
import { product } from "../records/support/products";
import { programWith, refusal, renderEngine } from "./engine-support";

type Ask = {
  readonly filters?: { readonly active?: boolean };
  readonly limit: number;
  readonly cursor?: string;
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
/** The products drawn, in their order. */
const names = (): string[] =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("td")?.textContent ?? "");
/** The tick of "Satışta" on the row at `place`. */
const tick = (place: number): HTMLInputElement =>
  screen.getAllByRole("checkbox")[place] as HTMLInputElement;
const toggle = async (place: number): Promise<void> => {
  fireEvent.click(tick(place));
  await settle();
};

/** A program with `count` products on sale, filtered and paged by the data process. */
const shop = (count: number) => {
  let rows: readonly RecordRow[] = Array.from({ length: count }, (_, at) =>
    product(`p${String(at)}`, { name: `Ürün ${String(at)}` })
  );
  let gate: Promise<void> | null = null;
  const change = (id: string, values: object): RecordRow => {
    rows = rows.map((row) =>
      row.id === id ? { ...row, ...values, version: row.version + 1 } : row
    );
    return rows.find((row) => row.id === id) as RecordRow;
  };
  const program = programWith({
    "products:list": (input: unknown) => {
      const { filters, limit, cursor = "0" } = input as Ask;
      const found = rows.filter(
        (row) =>
          row.deleted_at === null &&
          (filters?.active === undefined || row["active"] === filters.active)
      );
      const next = Number(cursor) + limit;
      const answer = {
        rows: found.slice(Number(cursor), next),
        total: found.length,
        nextCursor: next < found.length ? String(next) : null,
      };
      return gate === null ? answer : gate.then(() => answer);
    },
    "products:get": (id: unknown) => {
      const row = rows.find((each) => each.id === id);
      return row === undefined
        ? refusal("Kayıt bulunamadı.", [], "NOT_FOUND")
        : { ok: true, row };
    },
    "products:save": (input: unknown) => {
      const { id, active } = input as { id: string; active: boolean };
      return { ok: true, row: change(id, { active }) };
    },
  });
  return {
    program,
    change,
    /** Every list read from now on is answered, as it was asked, once the returned one is called. */
    hold: (): (() => void) => {
      let open = (): void => undefined;
      gate = new Promise((resolve) => {
        open = resolve;
      });
      return () => {
        gate = null;
        open();
      };
    },
    /** The record answers as another one from now on, or not at all. */
    replace: (id: string, by: RecordRow | null) => {
      rows = rows.flatMap((row) =>
        row.id !== id ? [row] : by === null ? [] : [by]
      );
    },
  };
};

const Products = (): ReactElement => {
  const [active, setActive] = useState(true);
  const list = useMoreList<RecordRow>("products:list", { filters: { active } });
  const cells = useProgramRecordCells<RecordRow>("product", {
    onChanged: list.reload,
  });
  return (
    <>
      <DataTable<RecordRow>
        label="Ürünler"
        rows={[...(list.data?.rows ?? [])]}
        getRowKey={(row) => row.id}
        columns={[
          { key: "name", label: "Ad", render: (row) => String(row["name"]) },
          {
            key: "active",
            label: "Satışta",
            render: (row) => String(row["active"]),
            ...cells("active"),
          },
        ]}
      />
      <ListCount list={list} />
      <button onClick={list.reload}>reload</button>
      <button onClick={() => setActive(!active)}>tab</button>
    </>
  );
};
const setup = async (count = 3) => {
  const made = shop(count);
  const view = renderEngine(made.program, <Products />);
  await settle();
  return { ...made, view };
};

describe("a row whose cell was written", () => {
  test("should stay in its place when its filter lets it go, and be written back there", async () => {
    await setup();
    await toggle(1);
    expect(names()).toEqual(["Ürün 0", "Ürün 1", "Ürün 2"]);
    expect(tick(1).checked).toBe(false);
    expect(screen.getByText("2 kayıt")).toBeTruthy();
    await press("reload");
    expect(names()).toEqual(["Ürün 0", "Ürün 1", "Ürün 2"]);
    await toggle(1);
    expect(tick(1).checked).toBe(true);
    expect(screen.getByText("3 kayıt")).toBeTruthy();
  });

  test("should keep several in the order they stood", async () => {
    await setup();
    await toggle(2);
    await toggle(0);
    await toggle(1);
    expect(names()).toEqual(["Ürün 0", "Ürün 1", "Ürün 2"]);
    expect(screen.getByText("0 kayıt")).toBeTruthy();
  });

  test("should be gone once another question is asked, and the list says what it finds", async () => {
    await setup();
    await toggle(1);
    await press("tab");
    expect(names()).toEqual(["Ürün 1"]);
    await press("tab");
    expect(names()).toEqual(["Ürün 0", "Ürün 2"]);
  });

  test("should be gone when the list is opened anew", async () => {
    const { program, view } = await setup();
    await toggle(1);
    view.unmount();
    renderEngine(program, <Products />);
    await settle();
    expect(names()).toEqual(["Ürün 0", "Ürün 2"]);
  });

  test("should not stay for what is changed elsewhere after it was answered again", async () => {
    const { change } = await setup();
    await toggle(1);
    await toggle(1);
    change("p1", { active: false });
    await press("reload");
    expect(names()).toEqual(["Ürün 0", "Ürün 2"]);
  });

  test("should stay when it is written again while the list is still being read", async () => {
    const { change, hold } = await setup();
    await toggle(1);
    const answer = hold();
    await toggle(1);
    // Taken off sale again before the reading that found it on sale is here.
    change("p1", { active: false });
    await toggle(1);
    answer();
    await settle();
    await press("reload");
    expect(names()).toEqual(["Ürün 0", "Ürün 1", "Ürün 2"]);
    expect(tick(1).checked).toBe(false);
    expect(screen.getByText("2 kayıt")).toBeTruthy();
  });

  test("should be no matter of a list beside it that does not draw it", async () => {
    const Suppliers = (): ReactElement => {
      const { data } = useMoreList<RecordRow>("party.supplier:list");
      return <p>{`tedarikçi ${String(data?.rows.length)}`}</p>;
    };
    const { program } = shop(2);
    const { invoke } = program.bridge;
    const answer = invoke.getMockImplementation() as typeof invoke;
    invoke.mockImplementation(async (channel: string, input?: unknown) =>
      (input as { channel?: string } | undefined)?.channel ===
      "party.supplier:list"
        ? { rows: [product("s1", { name: "Rize Çay" })], total: 1 }
        : answer(channel, input)
    );
    renderEngine(
      program,
      <>
        <Products />
        <Suppliers />
      </>
    );
    await settle();
    await toggle(0);
    expect(names()).toEqual(["Ürün 0", "Ürün 1"]);
    expect(screen.getByText("tedarikçi 1")).toBeTruthy();
  });

  test.each([
    ["deleted", product("p1", { deleted_at: "2026-12-25T09:00:00.000Z" })],
    ["gone for good", null],
    ["merged into another", product("p0", { name: "Ürün 0" })],
  ])("should not stay once its record is %s", async (_why, by) => {
    const made = await setup();
    await toggle(1);
    // A merged card is asked by its old id and answers as the one that stayed.
    if (by?.id === "p0")
      made.program.bridge.invoke.mockImplementation(
        async (_channel: string, input?: unknown) =>
          (input as { channel: string }).channel === "products:get"
            ? { ok: true, row: by }
            : { rows: [by], total: 1, nextCursor: null }
      );
    else made.replace("p1", by);
    await press("reload");
    expect(names()).not.toContain("Ürün 1");
    expect(names()).toContain("Ürün 0");
  });

  test("should keep its place over the pages of a long list", async () => {
    await setup(250);
    await press("Daha fazla göster");
    await toggle(150);
    expect(names()[150]).toBe("Ürün 150");
    expect(tick(150).checked).toBe(false);
    expect(screen.getByText("249 kayıttan ilk 200 tanesi")).toBeTruthy();
    await press("Daha fazla göster");
    expect(names()).toHaveLength(250);
    expect(screen.getByText("249 kayıt")).toBeTruthy();
  });

  test("should stay in a short record list too, with nothing to set", async () => {
    const { program } = shop(3);
    renderEngine(
      program,
      <RecordListSettings
        record="product"
        label="Ürünler"
        addLabel="Yeni ürün"
        emptyMessage="Henüz ürün yok."
        filters={{ active: true }}
        columns={[
          { key: "name", label: "Ad", render: (row) => String(row["name"]) },
          { key: "active", label: "Satışta", render: () => "" },
        ]}
      />
    );
    await settle();
    await toggle(1);
    expect(names()).toEqual(["Ürün 0", "Ürün 1", "Ürün 2"]);
    expect(tick(1).checked).toBe(false);
  });
});
