import { defineRecord } from "@handijitcom/engine-kit";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  DayStart,
  EngineProvider,
  PRINTOUT_TEXTS,
  PrintoutProvider,
  ProgramRecordDialog,
  ProgramSearch,
  useEngine,
  useKeptPrintouts,
  usePrintouts,
} from "../../lib/program-react";
import type { Engine } from "../../lib/program-react";
import { useTakenBack } from "../../lib/program-react/program-context";
import { ReadOnlyProvider, useNavigation, useOpen } from "../../lib/react";
import { product, term } from "../records/support/products";
import { readIn, violationsInBothThemes } from "../support/dom";
import {
  press,
  PROFILE,
  programWith,
  RECORDS,
  refusal,
  renderEngine,
  renderProgram,
} from "./engine-support";

/** Hands what a hook gives to the test. */
const probe = <T,>(use: () => T) => {
  const seen: { current: T | null } = { current: null };
  const Probe = (): ReactElement => {
    const value = use();
    return (
      <button
        onClick={() => {
          seen.current = value;
        }}
      >
        al
      </button>
    );
  };
  return {
    Probe,
    read: (): T => {
      fireEvent.click(screen.getByRole("button", { name: "al" }));
      return seen.current as T;
    },
  };
};

const laidOut = (title: string) => ({
  html: `<p>${title}</p>`,
  title,
  widthMm: 80,
});

describe("DayStart", () => {
  const day = (
    <DayStart channel="shell.day.start">
      <p>Bugün</p>
    </DayStart>
  );

  test("should write the day before the first screen is drawn", async () => {
    let finish: (value: unknown) => void = () => undefined;
    const program = programWith({
      "shell.day.start": () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });
    renderEngine(program, day);
    expect(screen.getByRole("status").textContent).toBe("Gün hazırlanıyor…");
    expect(screen.queryByText("Bugün")).toBeNull();
    await act(async () => finish(undefined));
    await screen.findByText("Bugün");
    expect(program.inputs("shell.day.start")).toEqual([{}]);
  });

  test("should open the screens although the day could not be prepared", async () => {
    renderEngine(programWith({ "shell.day.start": refusal("Olmadı.") }), day);
    await screen.findByText("Bugün");
  });

  test("should prepare the day once for every tab, a later one drawn at once", async () => {
    const program = programWith({ "shell.day.start": undefined });
    renderEngine(
      program,
      <>
        {day}
        {day}
      </>
    );
    await waitFor(() => expect(screen.getAllByText("Bugün")).toHaveLength(2));
    cleanup();
    renderEngine(program, day);
    expect(screen.queryByRole("status")).toBeNull();
    screen.getByText("Bugün");
    await act(async () => undefined);
    expect(program.inputs("shell.day.start")).toEqual([{}]);
  });

  test("should prepare the day again after what was read in is taken back", async () => {
    const program = programWith({ "shell.day.start": undefined });
    const { Probe, read } = probe(() => useTakenBack());
    renderEngine(
      program,
      <>
        {day}
        <Probe />
      </>
    );
    await screen.findByText("Bugün");
    const takenBack = read();
    await act(async () => takenBack());
    expect(program.inputs("shell.day.start")).toEqual([{}, {}]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("should try a day that could not be prepared again in the next tab", async () => {
    const program = programWith({ "shell.day.start": refusal("Olmadı.") });
    renderEngine(program, day);
    await screen.findByText("Bugün");
    cleanup();
    renderEngine(program, day);
    await screen.findByText("Bugün");
    expect(program.inputs("shell.day.start")).toEqual([{}, {}]);
  });

  test("should write nothing in a read-only program", async () => {
    const program = programWith({});
    renderEngine(
      program,
      <ReadOnlyProvider
        notice={{ message: "Lisans geçerli değil.", tooltip: "Lisans yok" }}
      >
        {day}
      </ReadOnlyProvider>
    );
    await screen.findByText("Bugün");
    expect(program.inputs("shell.day.start")).toEqual([]);
  });
});

describe("EngineProvider", () => {
  test("should give the screens the words, the modules, the records and the calls", async () => {
    const program = programWith({ "jobs.count": 3 });
    const { Probe, read } = probe(() => useEngine());
    renderEngine(program, <Probe />);
    const engine: Engine = read();
    expect(engine.term("product")).toBe("Ürün");
    expect(engine.term("unknown.word")).toBe("unknown.word");
    expect(engine.lower("product.plural")).toBe("ürünler");
    expect(engine.has("stok")).toBe(true);
    expect(engine.has("prim")).toBe(false);
    expect(engine.recordOf("supplier")?.id).toBe("supplier");
    expect(engine.recordOf("party.supplier")?.id).toBe("supplier");
    expect(engine.recordOf("none")).toBeUndefined();
    await expect(engine.call("jobs.count", { day: 1 })).resolves.toBe(3);
    expect(program.inputs("jobs.count")).toEqual([{ day: 1 }]);
  });

  test("should name the missing provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Engineless = (): null => {
      useEngine();
      return null;
    };
    const Printless = (): null => {
      usePrintouts();
      return null;
    };
    const Countless = (): null => {
      useKeptPrintouts();
      return null;
    };
    expect(() => renderProgram(programWith({}), <Engineless />)).toThrow(
      "useEngine needs EngineProvider"
    );
    expect(() => renderProgram(programWith({}), <Printless />)).toThrow(
      "usePrintouts needs PrintoutProvider"
    );
    expect(() => renderProgram(programWith({}), <Countless />)).toThrow(
      "useKeptPrintouts needs PrintoutProvider"
    );
    vi.restoreAllMocks();
  });
});

describe("PrintoutProvider", () => {
  const setup = (answers: Record<string, unknown>) => {
    const program = programWith({
      "document:preview": { url: "about:blank" },
      ...answers,
    });
    const { Probe, read } = probe(() => ({
      kept: useKeptPrintouts(),
      printouts: usePrintouts(),
    }));
    const texts = { renderFailed: "Fiş hazırlanamadı." };
    renderProgram(
      program,
      <PrintoutProvider texts={texts}>
        <Probe />
      </PrintoutProvider>
    );
    return { program, read, printouts: read().printouts };
  };
  const item = (record: string) => ({ output: "receipt", record });

  test("should show several documents one after the other and several as one", async () => {
    const { program, printouts } = setup({
      "outputs:render": (input: unknown) => {
        const { items } = input as { items: { record: string }[] };
        return {
          document: laidOut(items.map((each) => each.record).join("+")),
          error: null,
        };
      },
      "document:print": { printed: false, error: "Yazıcı kapalı." },
    });
    await act(() => printouts.printAll([item("a"), item("b")]));
    expect(screen.getByRole("dialog", { name: "a" })).toBeTruthy();
    await press("Yazdır");
    expect(screen.getByText("Yazıcı kapalı.")).toBeTruthy();
    await press("Kapat");
    // The next one starts clean: the first one's failure is not its own.
    expect(screen.getByRole("dialog", { name: "b" })).toBeTruthy();
    expect(screen.queryByText("Yazıcı kapalı.")).toBeNull();
    await press("Kapat");
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(() => printouts.printMerged([]));
    await act(() => printouts.printMerged([item("a"), item("b")]));
    expect(screen.getByRole("dialog", { name: "a+b" })).toBeTruthy();
    expect(program.inputs("outputs:render")).toHaveLength(3);
  });

  test("should show a document laid out elsewhere at its own size", async () => {
    const { program, printouts } = setup({
      "document:print": { printed: true, error: null },
    });
    act(() => printouts.show({ ...laidOut("Etiket"), heightMm: 40 }));
    await press("Yazdır");
    expect(program.inputs("document:print")).toEqual([
      { html: "<p>Etiket</p>", title: "Etiket", widthMm: 80, heightMm: 40 },
    ]);
  });

  describe("a document handed out", () => {
    const rendered = {
      "outputs:render": { document: laidOut("Fiş"), error: null },
      "document:print": { printed: true, error: null },
      "document:save-pdf": { fileName: "Fiş.pdf", error: null },
    };

    test("should be kept once it is printed or saved, never when it was only looked at", async () => {
      const { program, printouts, read } = setup({
        ...rendered,
        "outputs.keep": {},
      });
      await act(() => printouts.print(item("a")));
      await press("Kapat");
      expect(program.inputs("outputs.keep")).toEqual([]);
      expect(read().kept).toBe(0);
      await act(() => printouts.printMerged([item("a"), item("b")]));
      await press("Yazdır");
      expect(read().kept).toBe(1);
      await press("PDF kaydet");
      expect(program.inputs("outputs.keep")).toEqual([
        { items: [item("a"), item("b")], by: "print" },
        { items: [item("a"), item("b")], by: "pdf" },
      ]);
      // The count moves, what the screens print with stays the same.
      expect(read().kept).toBe(2);
      expect(read().printouts).toBe(printouts);
    });

    test("should not be kept when nothing came out", async () => {
      const { program, printouts, read } = setup({
        ...rendered,
        "document:print": { printed: false, error: null },
        "document:save-pdf": { fileName: null, error: null },
      });
      await act(() => printouts.print(item("a")));
      await press("Yazdır");
      await press("PDF kaydet");
      expect(program.inputs("outputs.keep")).toEqual([]);
      expect(read().kept).toBe(0);
    });

    test("should say that its copy was not kept, but not for an engine without the operation", async () => {
      const answers: unknown[] = [
        {
          ...refusal("Bu işlem bu programda yok.", [], "FORBIDDEN"),
          details: { reason: "channelUnknown", channel: "outputs.keep" },
        },
        refusal("Kayıt bulunamadı.", [], "NOT_FOUND"),
      ];
      const { program, printouts, read } = setup({
        ...rendered,
        "outputs.keep": () => {
          const next = answers.shift();
          if (next === undefined) throw new Error("ipc");
          return next;
        },
      });
      await act(() => printouts.print(item("a")));
      await press("Yazdır");
      expect(program.inputs("outputs.keep")).toHaveLength(1);
      expect(screen.queryByText("Bu işlem bu programda yok.")).toBeNull();
      await press("Yazdır");
      expect(screen.getByText("Kayıt bulunamadı.")).toBeTruthy();
      await press("Yazdır");
      expect(screen.getByText(PRINTOUT_TEXTS.keepFailed)).toBeTruthy();
      expect(read().kept).toBe(0);
    });

    test("should not be kept by a program that takes no writes", async () => {
      const program = programWith({
        "document:preview": { url: "about:blank" },
        ...rendered,
      });
      const { Probe, read } = probe(() => ({
        kept: useKeptPrintouts(),
        printouts: usePrintouts(),
      }));
      renderProgram(
        program,
        <ReadOnlyProvider
          notice={{ tooltip: "Lisans geçerli değil." } as never}
        >
          <PrintoutProvider>
            <Probe />
          </PrintoutProvider>
        </ReadOnlyProvider>
      );
      const { printouts } = read();
      await act(() => printouts.print(item("a")));
      await press("Yazdır");
      expect(program.inputs("document:print")).toHaveLength(1);
      expect(program.inputs("outputs.keep")).toEqual([]);
      expect(read().kept).toBe(0);
    });
  });

  test("should say why a document could not be made", async () => {
    const answers = [
      { document: null, error: "Kayıt bulunamadı." },
      { document: null, error: null },
    ];
    const { printouts } = setup({
      "outputs:render": () => {
        const next = answers.shift();
        if (next === undefined) throw new Error("ipc");
        return next;
      },
    });
    await act(() => printouts.print(item("a")));
    expect(screen.getByText("Kayıt bulunamadı.")).toBeTruthy();
    await act(() => printouts.print(item("a")));
    await act(() => printouts.print(item("a")));
    expect(screen.getAllByText("Fiş hazırlanamadı.").length).toBeGreaterThan(0);
    expect(screen.queryByText("ipc")).toBeNull();
  });

  test("should say where a file went, why it did not, and nothing when it was given up", async () => {
    const files = [
      { fileName: "kasa.xlsx", error: null },
      { fileName: null, error: null },
    ];
    const { program, printouts } = setup({
      "outputs:excel": () => files.shift(),
      "outputs:save-file": (input: unknown) => {
        if ((input as { channel: string }).channel === "einvoice.xml")
          return { fileName: null, error: "Vergi no eksik." };
        throw new Error("EPERM");
      },
    });
    await act(() => printouts.excel({ output: "cash", record: "1" }));
    expect(screen.getByText("kasa.xlsx kaydedildi.")).toBeTruthy();
    await act(() => printouts.excel({ output: "cash", record: "1" }));
    expect(screen.getAllByText(/kaydedildi/)).toHaveLength(1);
    await act(() => printouts.saveFile({ channel: "einvoice.xml" }));
    expect(screen.getByText("Vergi no eksik.")).toBeTruthy();
    await act(() => printouts.saveFile({ channel: "other" }));
    expect(screen.getByText(PRINTOUT_TEXTS.fileFailed)).toBeTruthy();
    expect(program.inputs("outputs:excel")).toHaveLength(2);
  });
});

describe("ProgramRecordDialog", () => {
  const answers = {
    "products:save": (input: unknown) => ({
      ok: true,
      row: product("p9", input as object),
    }),
    "party.supplier:list": {
      rows: [
        { id: "s1", name: "Rize Çay" },
        { id: "s2", name: null },
      ],
      total: 2,
    },
    "party.supplier:get": (input: unknown) =>
      input === "s1"
        ? { ok: true, row: { id: "s1", name: "Rize Çay" } }
        : refusal("Kayıt bulunamadı.", [], "NOT_FOUND"),
  };

  /** Opens a reference's list and types in its search. */
  const searchIn = async (field: HTMLElement, text: string): Promise<void> => {
    fireEvent.click(field);
    await act(async () => {
      fireEvent.change(field, {
        target: { value: text },
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
  };

  test("should save a new record through its own channels", async () => {
    const program = programWith(answers);
    const onSaved = vi.fn();
    renderEngine(
      program,
      <ProgramRecordDialog
        record="products"
        title="Ürün ekle"
        fields={["name", "code"]}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.change(screen.getByLabelText(/Ürün adı/), {
      target: { value: "Ayran" },
    });
    await press("Kaydet");
    expect(program.inputs("products:save")).toEqual([
      expect.objectContaining({ name: "Ayran" }),
    ]);
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p9" }),
      true
    );
  });

  test("should name a reference by its record's title and search its choices", async () => {
    const program = programWith(answers);
    renderEngine(
      program,
      <ProgramRecordDialog
        record="product"
        row={product("p1", { name: "Çay", supplier: "s1" })}
        title="Çay"
        fields={["name", "supplier"]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    const supplier = screen.getByLabelText(/Tedarikçi/);
    await waitFor(() => expect(readIn(supplier)).toBe("Rize Çay"));
    await searchIn(supplier, "riz");
    expect(program.inputs("party.supplier:list")).toContainEqual(
      expect.objectContaining({ search: "riz", limit: 20 })
    );
  });

  test.each([
    ["the engine's filters", undefined, { active: true }],
    ["its own over them", { supplier: { city: "Rize" } }, { city: "Rize" }],
  ])("should offer the records of %s", async (_, own, filters) => {
    const program = programWith(answers);
    renderEngine(
      program,
      <EngineProvider
        profile={PROFILE}
        terms={term}
        records={RECORDS}
        refFilters={{ products: { supplier: { active: true } } }}
      >
        <ProgramRecordDialog
          record="product"
          row={product("p1", { name: "Çay", supplier: "s1" })}
          title="Çay"
          fields={["name", "supplier"]}
          refFilters={own}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      </EngineProvider>
    );
    await searchIn(screen.getByLabelText(/Tedarikçi/), "riz");
    expect(program.inputs("party.supplier:list")).toContainEqual(
      expect.objectContaining({ search: "riz", filters })
    );
  });

  test("should offer them in a table field's column, and know no filter of a record it has not", async () => {
    const ORDER = defineRecord({
      id: "order",
      module: "stok",
      class: "main",
      channel: "orders",
      terms: { one: "order", many: "order.plural" },
      fields: {
        name: { kind: "text", label: "Ad", required: true, search: true },
        lines: {
          kind: "rows",
          label: "Satırlar",
          columns: {
            product: {
              kind: "ref",
              record: "product",
              display: "name",
              label: "Ürün",
            },
            note: { kind: "text", label: "Not" },
          },
        },
      },
      title: "name",
      list: {
        columns: [{ field: "name" }],
        defaultSort: { field: "name", direction: "asc" },
      },
    } as never) as (typeof RECORDS)[number];
    const engine = probe(useEngine);
    const dialog = (key: string): ReactElement => (
      <EngineProvider
        profile={PROFILE}
        terms={term}
        records={[...RECORDS, ORDER]}
      >
        <engine.Probe />
        <ProgramRecordDialog
          record="order"
          title="Yeni sipariş"
          fields={["name"]}
          refFilters={{ [key]: { active: true } }}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      </EngineProvider>
    );
    const { unmount } = renderEngine(programWith({}), dialog("lines.product"));
    expect(screen.getByLabelText(/^Ad/)).toBeTruthy();
    expect(engine.read().refFiltersOf("unknown")).toBeUndefined();
    unmount();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderEngine(programWith({}), dialog("lines.note"))).toThrow(
      '"lines.note" is not a reference of "order"'
    );
    vi.restoreAllMocks();
  });

  test("should refuse a filter of a field that is no reference", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      renderEngine(
        programWith({}),
        <ProgramRecordDialog
          record="product"
          title="x"
          fields={["name"]}
          refFilters={{ name: { active: true } }}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      )
    ).toThrow('"name" is not a reference of "product"');
    vi.restoreAllMocks();
  });

  test("should open over a reference that is gone", async () => {
    const program = programWith({ ...answers, "party.supplier:list": {} });
    renderEngine(
      program,
      <ProgramRecordDialog
        record="product"
        row={product("p1", { name: "Çay", supplier: "s7" })}
        title="Çay"
        fields={["name", "supplier"]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    await waitFor(() =>
      expect(program.inputs("party.supplier:get")).toEqual(["s7"])
    );
    const supplier = screen.getByLabelText(/Tedarikçi/);
    // Said in the box until the user types in it.
    await waitFor(() => expect(readIn(supplier)).toBe("Adı okunamadı"));
    await searchIn(supplier, "x");
    expect(screen.queryByText("s7")).toBeNull();
  });

  test("should name a record the engine does not have", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      renderEngine(
        programWith({}),
        <ProgramRecordDialog
          record="ghost"
          title="x"
          fields={["name"]}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      )
    ).toThrow('"ghost" is not one of the engine\'s records');
    vi.restoreAllMocks();
  });
});

type Route = { view: string; id?: string };

describe("ProgramSearch", () => {
  const vehicle = { kind: "vehicle", id: "v1", title: "34 ABC 12" };
  const party = { kind: "party", id: "c1", title: "Ayşe Yılmaz" };
  const Where = (): ReactElement => {
    const { route } = useNavigation<Route>();
    return <p data-testid="where">{`${route.view}:${route.id ?? ""}`}</p>;
  };
  const setup = (answers: Record<string, unknown>) => {
    const program = programWith(answers);
    renderProgram(
      program,
      <>
        <ProgramSearch<Route>
          routeOf={(hit) =>
            hit.kind === "secret"
              ? null
              : { view: hit.kind, id: String(hit.id) }
          }
          kindLabels={{ vehicle: "Araç" }}
        />
        <Where />
      </>
    );
    const box = screen.getByRole("combobox");
    return {
      program,
      box,
      search: async (text: string) => {
        await act(async () => {
          fireEvent.focus(box);
          fireEvent.change(box, { target: { value: text } });
          await new Promise((resolve) => setTimeout(resolve, 130));
        });
      },
    };
  };
  const titles = (): (string | null | undefined)[] =>
    screen
      .getAllByRole("option")
      .map((each) => each.querySelector(".hd-search__title")?.textContent);

  test("should put a scanned code's record first, once, and open it on Enter", async () => {
    const { box, search } = setup({
      "shell.scan.route": vehicle,
      "shell.search": [
        party,
        vehicle,
        { ...vehicle, kind: "party" },
        { ...party, kind: "secret" },
      ],
    });
    await search("34ABC12");
    expect(titles()).toEqual(["34 ABC 12", "Ayşe Yılmaz", "34 ABC 12"]);
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByTestId("where").textContent).toBe("vehicle:v1");
  });

  test("should not route words, and only route a code longer than the search takes", async () => {
    const { program, search } = setup({
      "shell.scan.route": null,
      "shell.search": [party],
    });
    await search("ayşe yılmaz");
    expect(program.inputs("shell.scan.route")).toEqual([]);
    expect(titles()).toEqual(["Ayşe Yılmaz"]);
    await search("0".repeat(101));
    expect(program.inputs("shell.scan.route")).toHaveLength(1);
    expect(program.inputs("shell.search")).toEqual([{ text: "ayşe yılmaz" }]);
  });
});

describe("useOpen", () => {
  test("should open a record's page and give nothing without an id", () => {
    const { Probe, read } = probe(() => ({
      open: useOpen<Route>(),
      route: useNavigation<Route>().route,
    }));
    renderProgram(programWith({}), <Probe />);
    const { open } = read();
    expect(open("party", null)).toBeUndefined();
    expect(open("party", undefined)).toBeUndefined();
    expect(open("party", "")).toBeUndefined();
    act(() => open("party", "c1")?.());
    expect(read().route).toEqual({ view: "party", id: "c1" });
  });
});
