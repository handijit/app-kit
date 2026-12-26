import { ToastHub } from "@handijitcom/ui";
import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LABELS } from "../../lib/index";
import {
  AppKitProvider,
  CompaniesSettings,
  DocumentEditor,
  HomePage,
  ListPage,
  NavigationProvider,
  RecordPage,
  SalesRegister,
  StatementTable,
  WriteButton,
} from "../../lib/react";
import { renderUi } from "../react-screens/ui";

/*
 * A button that does its work by the press alone says it is at work until the answer, takes no
 * second press meanwhile, and opens again with the reason when the work is refused.
 */

/** Notices outlive a test: each says its own. */
const refusalOf = (name: string): string => `Yoklama kapatılamadı: ${name}.`;

/** Work whose answer comes when the test says so. */
const slow = () => {
  const answers: { resolve: () => void; reject: (cause: Error) => void }[] = [];
  const work = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        answers.push({ resolve, reject });
      })
  );
  return { answers, work };
};

const show = (ui: ReactElement) =>
  renderUi(
    <AppKitProvider>
      <NavigationProvider initial={{ view: "home" }}>
        <main>{ui}</main>
        <ToastHub />
      </NavigationProvider>
    </AppKitProvider>
  );

const button = (): HTMLButtonElement =>
  screen.getByRole("button", { name: /^Kapat dersi/ });
const settle = (answer: () => void) =>
  act(async () => {
    answer();
    await Promise.resolve();
  });

type Work = () => void | Promise<void>;
const LABEL = "Kapat dersi";
const SCREENS: readonly [string, (work: Work) => ReactElement][] = [
  ["WriteButton", (work) => <WriteButton onClick={work}>{LABEL}</WriteButton>],
  [
    "a record's next step",
    (work) => (
      <RecordPage
        title="Ders"
        nextStep={{ label: LABEL, onClick: work }}
        tabs={[{ id: "a", label: "Bilgiler", content: "x" }]}
      />
    ),
  ],
  [
    "a waiting row of Bugün",
    (work) => (
      <HomePage
        primaryAction={{ label: "Yeni ders", onClick: () => undefined }}
        tiles={[]}
        nextUp={[
          {
            id: "a",
            title: "Yoga",
            onOpen: () => undefined,
            action: { label: LABEL, onClick: work },
          },
        ]}
      />
    ),
  ],
  [
    "a list's main action",
    (work) => (
      <ListPage
        title="Dersler"
        primaryAction={{ label: LABEL, onClick: work }}
        search={{ value: "", onChange: () => undefined, placeholder: "Ara" }}
        empty={{ title: "Ders yok" }}
      >
        x
      </ListPage>
    ),
  ],
  [
    "a list's print action",
    (work) => (
      <ListPage
        title="Dersler"
        moreActions={[{ id: "print", label: LABEL, onSelect: work }]}
        search={{ value: "", onChange: () => undefined, placeholder: "Ara" }}
        empty={{ title: "Ders yok" }}
      >
        x
      </ListPage>
    ),
  ],
  ...[true, false].map((isWrite): [string, (work: Work) => ReactElement] => [
    `a document's action (isWrite: ${String(isWrite)})`,
    (work) => (
      <DocumentEditor<{ id: string }>
        title="Fatura"
        columns={[]}
        lines={[]}
        lineKey={(line) => line.id}
        onLinesChange={() => undefined}
        totals={[]}
        actions={[{ id: "a", label: LABEL, run: work, isWrite }]}
      />
    ),
  ]),
  [
    "a payment of the register",
    (work) => (
      <SalesRegister
        lines={
          [
            { id: "a", name: "Su", quantity: 10_000, unitPrice: 0, total: 0 },
          ] as never
        }
        totals={[]}
        onScan={() => true}
        onQuantityChange={() => undefined}
        onRemove={() => undefined}
        payments={[{ id: "a", label: LABEL, onPay: work }]}
      />
    ),
  ],
];

afterEach(() => {
  vi.useRealTimers();
});

describe("a button at work", () => {
  test.each(SCREENS)("%s", async (name, draw) => {
    const { answers, work } = slow();
    show(draw(work));
    expect(button().getAttribute("aria-busy")).not.toBe("true");
    fireEvent.click(button());
    expect(button().getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button());
    expect(work).toHaveBeenCalledTimes(1);

    await settle(() => answers[0]?.reject(new Error(refusalOf(name))));
    expect(button().getAttribute("aria-busy")).not.toBe("true");
    expect(button().disabled).toBe(false);
    expect(screen.getByText(refusalOf(name))).toBeTruthy();

    // The register takes no payment within the same press (400 ms).
    await act(() => new Promise((done) => setTimeout(done, 450)));
    fireEvent.click(button());
    expect(work).toHaveBeenCalledTimes(2);
    await settle(() => answers[1]?.resolve());
    expect(button().disabled).toBe(false);
  });

  test("two presses before the screen is drawn are one", async () => {
    const { answers, work } = slow();
    show(<WriteButton onClick={work}>{LABEL}</WriteButton>);
    act(() => {
      button().click();
      button().click();
    });
    expect(work).toHaveBeenCalledTimes(1);
    await settle(() => answers[0]?.resolve());
  });

  test("work that returns nothing, and the caller's own state, are as before", () => {
    const work = vi.fn();
    const { rerender } = show(
      <WriteButton onClick={work}>{LABEL}</WriteButton>
    );
    fireEvent.click(button());
    fireEvent.click(button());
    expect(work).toHaveBeenCalledTimes(2);
    expect(button().hasAttribute("aria-busy")).toBe(false);
    rerender(
      <AppKitProvider>
        <WriteButton isLoading>{LABEL}</WriteButton>
      </AppKitProvider>
    );
    expect(button().getAttribute("aria-busy")).toBe("true");
  });

  test("a record's other action beside the step is greyed until its answer", async () => {
    const { answers, work } = slow();
    show(
      <RecordPage
        title="Ders"
        secondaryActions={[{ id: "a", label: LABEL, onSelect: work }]}
        tabs={[{ id: "a", label: "Bilgiler", content: "x" }]}
      />
    );
    fireEvent.click(button());
    expect(button().disabled).toBe(true);
    await settle(() => answers[0]?.reject(new Error(refusalOf("beside"))));
    expect(button().disabled).toBe(false);
    expect(screen.getByText(refusalOf("beside"))).toBeTruthy();
  });

  test("a list's action in the menu: the menu's button says it, the item waits", async () => {
    const { answers, work } = slow();
    show(
      <ListPage
        title="Dersler"
        moreActions={[
          { id: "a", label: LABEL, onSelect: work },
          { id: "b", label: "Silinenleri göster", onSelect: () => undefined },
        ]}
        search={{ value: "", onChange: () => undefined, placeholder: "Ara" }}
        empty={{ title: "Ders yok" }}
      >
        x
      </ListPage>
    );
    const more = screen.getByRole("button", { name: "Diğer işlemler" });
    const item = (name: string) => screen.getByRole("menuitem", { name });
    fireEvent.click(more);
    fireEvent.click(item(LABEL));
    expect(more.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(more);
    expect(item(LABEL).getAttribute("aria-disabled")).toBe("true");
    expect(item("Silinenleri göster").getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(item(LABEL));
    expect(work).toHaveBeenCalledTimes(1);
    await settle(() => answers[0]?.reject(new Error(refusalOf("menu"))));
    expect(more.getAttribute("aria-busy")).toBe("false");
    expect(item(LABEL).getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByText(refusalOf("menu"))).toBeTruthy();
  });

  test("a statement's print and export, each by itself", async () => {
    const print = slow();
    const save = slow();
    const range = { from: "2026-01-01", to: "2026-12-26" };
    show(
      <StatementTable
        rows={[]}
        range={range}
        onRangeChange={() => undefined}
        onPrint={print.work}
        onExport={save.work}
      />
    );
    const words = DEFAULT_LABELS.templates.account;
    const named = (name: string) => screen.getByRole("button", { name });
    const buttons = [named(words.print), named(words.export)] as const;
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[0]);
    expect(print.work).toHaveBeenCalledExactlyOnceWith(range);
    expect(buttons[0].getAttribute("aria-busy")).toBe("true");
    expect(buttons[1].getAttribute("aria-busy")).not.toBe("true");
    fireEvent.click(buttons[1]);
    expect(save.work).toHaveBeenCalledExactlyOnceWith(range);
    await settle(() => print.answers[0]?.resolve());
    expect(buttons[0].getAttribute("aria-busy")).not.toBe("true");
    expect(buttons[1].getAttribute("aria-busy")).toBe("true");
    await settle(() => save.answers[0]?.resolve());
  });

  test("a statement's document: its link says it, the row opens it once", async () => {
    const { answers, work } = slow();
    const quick = vi.fn();
    const row = { date: "2026-12-26", debit: 0, credit: 1_000, balance: 0 };
    show(
      <StatementTable
        rows={[
          { ...row, id: "a", document: { label: "Makbuz 7", onOpen: work } },
          { ...row, id: "b", document: { label: "Makbuz 8", onOpen: quick } },
        ]}
        range={{ from: "2026-01-01", to: "2026-12-26" }}
        onRangeChange={() => undefined}
        onPrint={() => undefined}
      />
    );
    const link = screen.getByRole("button", { name: "Makbuz 7" });
    const isBusy = () => link.closest("[aria-busy=true]") !== null;
    fireEvent.click(link);
    fireEvent.click(link);
    expect(work).toHaveBeenCalledTimes(1);
    expect(isBusy()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Makbuz 8" }));
    expect(quick).toHaveBeenCalledTimes(1);
    await settle(() => answers[0]?.reject(new Error(refusalOf("receipt"))));
    expect(isBusy()).toBe(false);
    expect(screen.getByText(refusalOf("receipt"))).toBeTruthy();
  });

  test("a document's line being removed", async () => {
    const { answers, work } = slow();
    show(
      <DocumentEditor<{ id: string }>
        title="Sipariş"
        columns={[
          {
            key: "id",
            label: "Ürün",
            width: "1fr",
            render: ({ id }) => id,
            isRowHeader: true,
          },
          { key: "note", label: "Not", width: "1fr", render: () => "-" },
        ]}
        lines={[{ id: "Su" }, { id: "Ayran" }]}
        lineKey={(line) => line.id}
        onLinesChange={() => undefined}
        onRemoveLine={work}
        totals={[]}
        actions={[]}
      />
    );
    const row = () => screen.getByRole("row", { name: /Su/ });
    const remove = () =>
      fireEvent.keyDown(within(row()).getAllByRole("gridcell")[0] as Element, {
        key: "Backspace",
        ctrlKey: true,
      });
    remove();
    remove();
    expect(work).toHaveBeenCalledExactlyOnceWith({ id: "Su" });
    expect(row().getAttribute("aria-busy")).toBe("true");
    await settle(() => answers[0]?.reject(new Error(refusalOf("line"))));
    expect(row().getAttribute("aria-busy")).toBeNull();
    expect(screen.getByText(refusalOf("line"))).toBeTruthy();
  });

  test("a company being put away", async () => {
    const { answers, work } = slow();
    show(
      <CompaniesSettings
        companies={[
          { id: "a", name: "Akın", lastOpenedAt: null, archivedAt: null },
        ]}
        currentId="b"
        onSwitch={() => undefined}
        onCreate={() => undefined}
        onRename={() => undefined}
        onArchive={work}
        onUnarchive={() => undefined}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Arşivle" }));
    expect(
      screen.getByRole("button", { name: /Arşivle/ }).getAttribute("aria-busy")
    ).toBe("true");
    await settle(() => answers[0]?.resolve());
  });
});
