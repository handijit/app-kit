import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  askBeforeLosingWork,
  CollectDialog,
  isBeingCorrected,
  NewRecordPage,
  UnsavedWorkGuard,
  useAcceptQuestion,
} from "../../lib/react";
import { RecordForm, RecordFormDialog, recordTerms } from "../../lib/records";
import type { RecordFormDialogProps } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { product, PRODUCT, term } from "./support/products";

/* 8.31: main's question about a save (`details.accept`) is asked, not shown as a dead end. */

const TERMS = recordTerms(PRODUCT, term);
const SENTENCE = "Kasada 500,00 TL var. Yine de yazılsın mı?";

const asking = (word: string, message = SENTENCE) => ({
  ok: false as const,
  code: "INSUFFICIENT_BALANCE",
  message,
  fields: [],
  details: { accept: word, field: "name" },
});

/** Main: asks each word it was not given, then writes. */
const main = (...words: readonly string[]) =>
  vi.fn(async (input: unknown) => {
    const { accept = [] } = input as { accept?: string[] };
    const word = words.find((each) => !accept.includes(each));
    return Promise.resolve(
      word === undefined
        ? { ok: true as const, row: product("p9", { name: "Çay" }) }
        : asking(word)
    );
  });

type Save = ReturnType<typeof main>;
const clientOf = (save: Save) =>
  ({ save }) as unknown as RecordFormDialogProps["client"];

const dialog = (save: Save, onSaved = vi.fn()): ReactElement => (
  <AppKitProvider>
    <RecordFormDialog
      isOpen
      onClose={vi.fn()}
      definition={PRODUCT}
      terms={TERMS}
      client={clientOf(save)}
      row={null}
      fields={["name"]}
      title="Ürün ekle"
      submitLabel="Ekle"
      onSaved={onSaved}
    />
  </AppKitProvider>
);

const type = (value: string): void => {
  fireEvent.change(screen.getByTestId("field-name"), { target: { value } });
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole("button", { name }));
};
/** The question is there once its dialog is open: its words are drawn a step earlier. */
const asked = async (): Promise<void> => {
  await screen.findByRole("button", { name: "Düzelt" });
  expect(screen.getByText(SENTENCE)).toBeTruthy();
};
const answer = async (name: string): Promise<void> => {
  await asked();
  press(name);
};

describe("a record's dialog", () => {
  test("asks, and yes sends the same record again with every word said yes to", async () => {
    const save = main("insufficient_balance", "future_date");
    const onSaved = vi.fn();
    render(dialog(save, onSaved));
    type("Çay");
    press("Ekle");
    await answer("Evet, yine de");
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    await answer("Evet, yine de");
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const [first, second, third] = save.mock.calls.map(([input]) => input);
    expect(first).not.toHaveProperty("accept");
    expect(second).toEqual({
      ...(first as object),
      accept: ["insufficient_balance"],
    });
    expect(third).toEqual({
      ...(first as object),
      accept: ["insufficient_balance", "future_date"],
    });
  });

  test("no writes nothing and keeps what was typed; the next save asks again", async () => {
    const save = main("insufficient_balance");
    const onSaved = vi.fn();
    render(dialog(save, onSaved));
    type("Çay");
    press("Ekle");
    await answer("Düzelt");
    await waitFor(() => expect(screen.queryByText(SENTENCE)).toBeNull());
    const name = screen.getByTestId<HTMLInputElement>("field-name");
    expect(name.value).toBe("Çay");
    expect(document.activeElement).toBe(name);
    expect(name.selectionEnd).toBe(3);
    expect(save).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>("button", { name: "Ekle" }).disabled
      ).toBe(false)
    );
    press("Ekle");
    await answer("Evet, yine de");
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  test("a word already said yes to is not asked for ever: its refusal stands", async () => {
    const save = vi.fn(async () => Promise.resolve(asking("same")));
    render(dialog(save));
    type("Çay");
    press("Ekle");
    await answer("Evet, yine de");
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(SENTENCE, { exact: false })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Evet, yine de" })).toBeNull();
  });
});

describe("the way back to what may be a slip", () => {
  const Form = ({ field }: { field?: string }): ReactElement => {
    const write = useAcceptQuestion();
    return (
      <>
        <input name="amount" aria-label="Tutar" defaultValue="40000" />
        <textarea aria-label="Not" defaultValue="Peşin" />
        <input type="checkbox" aria-label="Fiş" />
        <button
          type="button"
          onClick={() => {
            void write(async () => {
              await Promise.resolve();
              throw Object.assign(new Error(SENTENCE), {
                details: { accept: "over_debt", field },
              });
            });
          }}
        >
          Tahsil et
        </button>
      </>
    );
  };
  const show = (field?: string) =>
    render(
      <AppKitProvider>
        <Form field={field} />
      </AppKitProvider>
    );
  const box = (name: string) =>
    screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>(name);
  const isSelectedWhole = (name: string): void => {
    const { value, selectionStart, selectionEnd } = box(name);
    expect(document.activeElement).toBe(box(name));
    expect([selectionStart, selectionEnd]).toEqual([0, value.length]);
  };

  test("'Düzelt' is the main button with the focus, and goes to the box the question names", async () => {
    show("amount");
    act(() => box("Not").focus());
    press("Tahsil et");
    await asked();
    const main = screen.getByRole("button", { name: "Düzelt" });
    expect(document.activeElement).toBe(main);
    expect(main.className).toMatch(/primary/);
    expect(
      screen.getByRole("button", { name: "Evet, yine de" }).className
    ).toMatch(/secondary/);
    press("Düzelt");
    await waitFor(() => isSelectedWhole("Tutar"));
  });

  test("Escape is 'Düzelt' too", async () => {
    show("amount");
    press("Tahsil et");
    await asked();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent(
      screen.getByRole("dialog"),
      new Event("cancel", { cancelable: true })
    );
    await waitFor(() => isSelectedWhole("Tutar"));
  });

  test("a question that names none goes to the last box typed in, not to a tick", async () => {
    show();
    act(() => box("Not").focus());
    act(() => box("Fiş").focus());
    press("Tahsil et");
    await answer("Düzelt");
    await waitFor(() => isSelectedWhole("Not"));
  });

  test("a box that is gone, or a named one that takes no text, breaks nothing", async () => {
    show("gone");
    press("Tahsil et");
    await answer("Düzelt");
    await waitFor(() => expect(screen.queryByText(SENTENCE)).toBeNull());
    const tick = box("Fiş");
    tick.name = "gone";
    press("Tahsil et");
    await answer("Düzelt");
    await waitFor(() => expect(document.activeElement).toBe(tick));
  });
});

describe("a record's page form", () => {
  test("asks beside the form; no keeps the draft, yes saves it", async () => {
    const save = main("insufficient_balance");
    const onSaved = vi.fn();
    render(
      <AppKitProvider>
        <main>
          <RecordForm
            definition={PRODUCT}
            terms={TERMS}
            client={clientOf(save) as never}
            row={null}
            onSaved={onSaved}
          />
        </main>
      </AppKitProvider>
    );
    type("Çay");
    press("Kaydet");
    await asked();
    expect(await violationsInBothThemes()).toEqual([]);
    press("Düzelt");
    await waitFor(() => expect(screen.queryByText(SENTENCE)).toBeNull());
    expect(screen.getByTestId<HTMLInputElement>("field-name").value).toBe(
      "Çay"
    );
    press("Kaydet");
    await answer("Evet, yine de");
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });
});

describe("a new record page", () => {
  const page = (save: Save, hasQuestions?: boolean): ReactElement => (
    <AppKitProvider>
      <main>
        <NewRecordPage
          title="Yeni gider"
          saveLabel="Gideri yaz"
          hasQuestions={hasQuestions}
          onSave={async (yes) => {
            const said = await save({ amount: 80_000, ...yes });
            if (!said.ok)
              throw Object.assign(new Error(said.message), {
                details: said.details,
              });
          }}
        >
          <input aria-label="Tutar" />
        </NewRecordPage>
      </main>
    </AppKitProvider>
  );

  test("asks where its save sends the yes on", async () => {
    const save = main("insufficient_balance");
    render(page(save, true));
    press("Gideri yaz");
    await answer("Evet, yine de");
    await waitFor(() =>
      expect(save).toHaveBeenLastCalledWith({
        amount: 80_000,
        accept: ["insufficient_balance"],
      })
    );
  });

  test("shows the sentence as before where it does not", async () => {
    render(page(main("insufficient_balance")));
    press("Gideri yaz");
    await screen.findByText(SENTENCE, { exact: false });
    expect(screen.queryByRole("button", { name: "Evet, yine de" })).toBeNull();
  });
});

describe("a question whose form is gone, and one without a provider", () => {
  const Asker = ({ said }: { said: (result: unknown) => void }) => {
    const write = useAcceptQuestion();
    return (
      <button
        type="button"
        onClick={() => {
          write(() => Promise.reject(refusal)).then(said, said);
        }}
      >
        Sor
      </button>
    );
  };
  const refusal = Object.assign(new Error(SENTENCE), {
    details: { accept: "over_debt" },
  });

  test("goes with the form that asked, and nothing was said to be corrected", async () => {
    const said = vi.fn();
    const view = (isOpen: boolean) => (
      <AppKitProvider>{isOpen && <Asker said={said} />}</AppKitProvider>
    );
    const { rerender } = render(view(true));
    press("Sor");
    await asked();
    rerender(view(false));
    await waitFor(() => expect(said).toHaveBeenCalledWith(null));
    expect(screen.queryByText(SENTENCE)).toBeNull();
  });

  test("without a provider the refusal stands", async () => {
    const said = vi.fn();
    render(<Asker said={said} />);
    press("Sor");
    await waitFor(() => expect(said).toHaveBeenCalledWith(refusal));
  });

  test("'Tahsil et' says nothing more about an amount being corrected", async () => {
    const Collect = (): ReactElement => {
      const write = useAcceptQuestion();
      return (
        <CollectDialog
          isOpen
          onClose={vi.fn()}
          suggested={400_000}
          onCollect={async () => {
            const written = await write(() => Promise.reject(refusal));
            if (written === null) throw refusal;
          }}
        />
      );
    };
    render(
      <AppKitProvider>
        <Collect />
      </AppKitProvider>
    );
    press("Tahsil et");
    await answer("Düzelt");
    await waitFor(() => expect(screen.queryByText(SENTENCE)).toBeNull());
    expect(isBeingCorrected(refusal)).toBe(true);
    expect(isBeingCorrected("x")).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("useAcceptQuestion", () => {
  test("throws any other failure, and a question whose form has left the screen", async () => {
    const seen: unknown[] = [];
    let refuse: (cause: unknown) => void = () => undefined;
    const Form = (): ReactElement => {
      const write = useAcceptQuestion();
      return (
        <>
          <button
            type="button"
            onClick={() => {
              write(
                () =>
                  new Promise((_resolve, reject) => {
                    refuse = reject;
                  })
              ).catch((cause: unknown) => seen.push(cause));
            }}
          >
            Yaz
          </button>
        </>
      );
    };
    const Screen = (): ReactElement => {
      const [isOpen, setOpen] = useState(true);
      return (
        <>
          {isOpen && <Form />}
          <button type="button" onClick={() => setOpen(false)}>
            Git
          </button>
        </>
      );
    };
    render(
      <AppKitProvider>
        <Screen />
      </AppKitProvider>
    );
    press("Yaz");
    refuse(null);
    await waitFor(() => expect(seen).toEqual([null]));
    press("Yaz");
    press("Git");
    refuse(asking("late"));
    await waitFor(() => expect(seen).toEqual([null, asking("late")]));
  });
});

describe("the way out of a record's form", () => {
  test("'Kaydet ve çık' saves the form and goes on; a missing name keeps the form, on the field", async () => {
    const save = main();
    const leave = vi.fn();
    render(
      <AppKitProvider>
        <RecordForm
          definition={PRODUCT}
          terms={TERMS}
          client={clientOf(save) as never}
          row={null}
          onSaved={vi.fn()}
        />
        <UnsavedWorkGuard />
      </AppKitProvider>
    );
    fireEvent.change(screen.getByTestId("field-code"), {
      target: { value: "C-1" },
    });
    act(() => askBeforeLosingWork(leave));
    press("Kaydet ve çık");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId("field-name"))
    );
    expect(save).not.toHaveBeenCalled();
    expect(leave).not.toHaveBeenCalled();
    type("Çay");
    act(() => askBeforeLosingWork(leave));
    press("Kaydet ve çık");
    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledTimes(1);
  });
});

/* 8.32: 40.000 typed for a debt of 4.000 went in without a word. */
describe("more collected than is owed", () => {
  const collect = vi.fn(async () => undefined);
  const Collect = ({ suggested = 400000 }): ReactElement => (
    <CollectDialog
      isOpen
      onClose={vi.fn()}
      suggested={suggested}
      onCollect={collect}
      note="IE000038 · 34 ABC 123"
    />
  );
  const amount = (): HTMLInputElement =>
    screen.getByRole<HTMLInputElement>("textbox", { name: /Tutar/ });
  const pay = async (typed: string): Promise<void> => {
    fireEvent.focus(amount());
    fireEvent.change(amount(), { target: { value: typed } });
    fireEvent.click(screen.getByRole("button", { name: "Tahsil et" }));
    await act(async () => undefined);
  };
  const question = (): HTMLElement | null =>
    screen.queryByText("Kalan 4.000,00 TL, siz 40.000,00 TL yazdınız.");

  test("is asked about; Düzelt goes back to the amount, selected, and writes nothing", async () => {
    collect.mockClear();
    render(
      <AppKitProvider>
        <Collect />
      </AppKitProvider>
    );
    expect(screen.getByText("IE000038 · 34 ABC 123")).toBeTruthy();
    await pay("40000");
    expect(question()).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Düzelt");
    fireEvent.click(screen.getByRole("button", { name: "Düzelt" }));
    await waitFor(() => expect(document.activeElement).toBe(amount()));
    expect(amount().selectionEnd).toBe(amount().value.length);
    expect(amount().selectionStart).toBe(0);
    expect(collect).not.toHaveBeenCalled();
  });

  test("is written on the question's own yes, which main is told", async () => {
    collect.mockClear();
    render(
      <AppKitProvider>
        <Collect />
      </AppKitProvider>
    );
    await pay("40000");
    fireEvent.click(screen.getByRole("button", { name: "Fazlasını da aldım" }));
    await waitFor(() =>
      expect(collect).toHaveBeenCalledWith({
        amount: 4000000,
        method: "cash",
        accept: ["over_debt"],
      })
    );
  });

  test("the debt itself, a part of it and an advance without a debt are not asked", async () => {
    collect.mockClear();
    const { unmount } = render(
      <AppKitProvider>
        <Collect />
      </AppKitProvider>
    );
    await pay("4000");
    await pay("100");
    unmount();
    render(
      <AppKitProvider>
        <Collect suggested={0} />
      </AppKitProvider>
    );
    await pay("500");
    expect(collect.mock.calls).toEqual([
      [{ amount: 400000, method: "cash" }],
      [{ amount: 10000, method: "cash" }],
      [{ amount: 50000, method: "cash" }],
    ]);
  });
});
