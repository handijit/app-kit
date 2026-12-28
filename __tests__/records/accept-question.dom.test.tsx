import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  NewRecordPage,
  useAcceptQuestion,
} from "../../lib/react";
import { RecordForm, RecordFormDialog, recordTerms } from "../../lib/records";
import type { RecordFormDialogProps } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { product, PRODUCT, term } from "./support/products";
import { Ui } from "./support/ui";

/* 8.31: main's question about a save (`details.accept`) is asked, not shown as a dead end. */

const TERMS = recordTerms(PRODUCT, term);
const SENTENCE = "Kasada 500,00 TL var. Yine de yazılsın mı?";

const asking = (word: string, message = SENTENCE) => ({
  ok: false as const,
  code: "INSUFFICIENT_BALANCE",
  message,
  fields: [],
  details: { accept: word },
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
const answer = async (name: string): Promise<void> => {
  await screen.findByText(SENTENCE);
  press(name);
};

describe("a record's dialog", () => {
  test("asks, and yes sends the same record again with every word said yes to", async () => {
    const save = main("insufficient_balance", "future_date");
    const onSaved = vi.fn();
    render(dialog(save, onSaved));
    type("Çay");
    press("Ekle");
    await answer("Evet, kaydet");
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    await answer("Evet, kaydet");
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
    await answer("Hayır, düzelt");
    await waitFor(() => expect(screen.queryByText(SENTENCE)).toBeNull());
    expect(screen.getByTestId<HTMLInputElement>("field-name").value).toBe(
      "Çay"
    );
    expect(save).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>("button", { name: "Ekle" }).disabled
      ).toBe(false)
    );
    press("Ekle");
    await answer("Evet, kaydet");
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  test("a word already said yes to is not asked for ever: its refusal stands", async () => {
    const save = vi.fn(async () => Promise.resolve(asking("same")));
    render(dialog(save));
    type("Çay");
    press("Ekle");
    await answer("Evet, kaydet");
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(SENTENCE, { exact: false })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Evet, kaydet" })).toBeNull();
  });
});

describe("a record's page form", () => {
  test("asks beside the form; no keeps the draft, yes saves it", async () => {
    const save = main("insufficient_balance");
    const onSaved = vi.fn();
    render(
      <Ui>
        <main>
          <RecordForm
            definition={PRODUCT}
            terms={TERMS}
            client={clientOf(save) as never}
            row={null}
            onSaved={onSaved}
          />
        </main>
      </Ui>
    );
    type("Çay");
    press("Kaydet");
    await screen.findByText(SENTENCE);
    expect(await violationsInBothThemes()).toEqual([]);
    press("Hayır, düzelt");
    await waitFor(() => expect(screen.queryByText(SENTENCE)).toBeNull());
    expect(screen.getByTestId<HTMLInputElement>("field-name").value).toBe(
      "Çay"
    );
    press("Kaydet");
    await answer("Evet, kaydet");
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });
});

describe("a new record page", () => {
  const page = (save: Save, hasQuestions?: boolean): ReactElement => (
    <Ui>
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
    </Ui>
  );

  test("asks where its save sends the yes on", async () => {
    const save = main("insufficient_balance");
    render(page(save, true));
    press("Gideri yaz");
    await answer("Evet, kaydet");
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
    expect(screen.queryByRole("button", { name: "Evet, kaydet" })).toBeNull();
  });
});

describe("useAcceptQuestion", () => {
  test("throws any other failure, and a question whose form has left the screen", async () => {
    const seen: unknown[] = [];
    let refuse: (cause: unknown) => void = () => undefined;
    const Form = (): ReactElement => {
      const { write, question } = useAcceptQuestion();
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
          {question}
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
