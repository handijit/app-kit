import { toast, ToastHub } from "@handijitcom/ui";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";

import { DEFAULT_LABELS } from "../../../lib/index";
import {
  createDraftStore,
  memoryStorage,
  RECORD_TEXTS,
  RecordScreen,
} from "../../../lib/records";
import type { RecordRow, RecordScreenProps } from "../../../lib/records";
import { createFiles, createProducts, PRODUCT, term } from "./products";
import { Ui } from "./ui";

const T = RECORD_TEXTS;

/** Lets every answer that is already settled reach the screen. */
const flush = async (): Promise<void> => {
  await act(async () => {
    for (let index = 0; index < 20; index += 1) await Promise.resolve();
  });
};

/** The choices of the `ref` fields and filters: two suppliers, filtered by the typed text. */
const createOptions = () =>
  vi.fn(async (record: string, search: string) =>
    [
      { value: "s1", label: "Rize Çay A.Ş.", description: record },
      { value: "s2", label: "Ankara Gıda" },
    ].filter((option) =>
      option.label
        .toLocaleLowerCase("tr")
        .includes(search.toLocaleLowerCase("tr"))
    )
  );

/** The product screen over rows in memory, inside ui's provider and its toast stack. */
const setup = (
  props: Partial<RecordScreenProps> = {},
  seed?: readonly RecordRow[],
  wrap: (element: ReactElement) => ReactElement = (element) => element
) => {
  const products = createProducts(seed);
  const files = createFiles();
  const options = createOptions();
  const store = createDraftStore({ storage: memoryStorage() });
  const build = (more: Partial<RecordScreenProps> = {}): ReactElement => (
    <Ui>
      <ToastHub regionLabel="Bildirimler" closeLabel="Kapat" />
      <main>
        {wrap(
          <RecordScreen
            definition={PRODUCT}
            client={products.client}
            files={files}
            term={term}
            options={options}
            draftStore={store}
            testId="products"
            {...props}
            {...more}
          />
        )}
      </main>
    </Ui>
  );
  const element = build();
  const view = render(element);
  /** Draws the same screen again with these props changed (a new `revision`). */
  const redraw = (more: Partial<RecordScreenProps>): void => {
    view.rerender(build(more));
  };
  return { products, files, options, store, view, element, redraw };
};

/** Closes every notice a test left. */
const clearToasts = (): void => {
  act(() => {
    toast.clear();
  });
};

const grid = (): HTMLElement => screen.getByRole("grid");
const cellOf = (name: string): Promise<HTMLElement> =>
  within(grid()).findByText(name);
const rowNamed = (name: string): HTMLElement =>
  within(grid()).getByText(name).closest('[role="row"]') as HTMLElement;
const detail = (): HTMLElement =>
  screen.getByRole("region", { name: DEFAULT_LABELS.listDetail.detail });
const filters = (): HTMLElement =>
  screen.getByRole("group", { name: T.list.filters });
const field = (name: string): HTMLInputElement =>
  within(detail()).getByTestId(`field-${name}`) as HTMLInputElement;
/** Types into a field of the detail, as a person does: the focus is there first. */
const type = (name: string, value: string): void => {
  field(name).focus();
  fireEvent.change(field(name), { target: { value } });
};
/** A name that starts with the text: a picker's name is its label and its value. */
const starting = (text: string): RegExp =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
const choose = (
  label: string | RegExp,
  option: string,
  root: HTMLElement = document.body
): void => {
  fireEvent.click(within(root).getByRole("combobox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};
/** A header button, not the bulk bar's of the same name. */
const menuButton = (label: string): HTMLElement =>
  screen
    .getAllByRole("button", { name: label })
    .find(
      (button) => button.closest('[role="toolbar"]') === null
    ) as HTMLElement;
const toastButton = (label: string): HTMLElement =>
  within(screen.getByRole("region", { name: "Bildirimler" })).getByRole(
    "button",
    { name: label }
  );
const ctrl = (key: string, extra: Partial<KeyboardEventInit> = {}): void => {
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key,
    ctrlKey: true,
    ...extra,
  });
};

export {
  cellOf,
  choose,
  clearToasts,
  createOptions,
  ctrl,
  detail,
  field,
  filters,
  flush,
  grid,
  menuButton,
  rowNamed,
  setup,
  starting,
  T,
  term,
  toastButton,
  type,
};
