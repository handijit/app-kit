import { ToastHub } from "@handijitcom/ui";
import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  CompaniesSettings,
  DocumentEditor,
  HomePage,
  ListPage,
  NavigationProvider,
  RecordPage,
  SalesRegister,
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
