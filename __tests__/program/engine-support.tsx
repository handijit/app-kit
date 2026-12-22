import { AppKitProvider, NavigationProvider } from "../../lib/react";
import { createProgramClient } from "../../lib/index";
import { ProgramStateProvider } from "../../lib/program-react/program-context";
import { defineRecord } from "@handijitcom/engine-kit";
import { toast, ToastHub, UiProvider } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, vi } from "vitest";

import { EngineProvider } from "../../lib/program-react";
import type { AnyRecordDefinition } from "../../lib/records";
import { PRODUCT, term } from "../records/support/products";
import { UI_LABELS } from "../react-screens/ui";

// A toast of one test is not the next one's.
afterEach(() => {
  act(() => toast.clear());
});

/** The data process's answer of a channel: a value, or what it does with the input. */
type Answers = Record<string, unknown>;

/** The data process's refusal, as it crosses to the page. */
const refusal = (
  message: string,
  fields: { field: string; message: string }[] = [],
  code = "INVALID"
) => ({ ok: false, code, message, fields });

const answerOf = (answers: Answers, channel: string, input: unknown) => {
  const answer = answers[channel];
  return typeof answer === "function"
    ? (answer as (input: unknown) => unknown)(input)
    : answer;
};

/** A program's client over fake answers; main's own channels are answered by the same table. */
const programWith = (answers: Answers) => {
  const calls: [string, unknown][] = [];
  const invoke = vi.fn(async (channel: string, input?: unknown) => {
    if (channel !== "program:invoke") {
      calls.push([channel, input]);
      return answerOf({ "program:seen": [], ...answers }, channel, input);
    }
    const operation = input as { channel: string; input?: unknown };
    calls.push([operation.channel, operation.input]);
    return answerOf(answers, operation.channel, operation.input);
  });
  return {
    bridge: { invoke },
    client: createProgramClient({ invoke }),
    /** The inputs a channel was called with. */
    inputs: (channel: string) =>
      calls.filter(([name]) => name === channel).map(([, input]) => input),
  };
};

type Program = ReturnType<typeof programWith>;

/** Renders under a program's providers, in the page's landmark. */
const renderProgram = (
  { client }: Program,
  ui: ReactElement,
  initial: { view: string } = { view: "home" }
): RenderResult => {
  const Wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <UiProvider labels={UI_LABELS}>
      <AppKitProvider>
        <ProgramStateProvider client={client}>
          <NavigationProvider initial={initial}>
            <main>{children}</main>
            <ToastHub />
          </NavigationProvider>
        </ProgramStateProvider>
      </AppKitProvider>
    </UiProvider>
  );
  return render(ui, { wrapper: Wrapper });
};

const PROFILE = { menu: ["today", "reports"], modules: ["stok"] } as const;

const SUPPLIER = defineRecord({
  id: "supplier",
  module: "stok",
  class: "main",
  channel: "party.supplier",
  terms: { one: "supplier", many: "supplier.plural" },
  fields: {
    name: { kind: "text", label: "Ad", required: true, search: true },
  },
  title: "name",
  list: {
    columns: [{ field: "name" }],
    defaultSort: { field: "name", direction: "asc" },
  },
});

const RECORDS = [PRODUCT, SUPPLIER] as readonly AnyRecordDefinition[];

/** `renderProgram` with an engine of two records, a product and its supplier. */
const renderEngine = (program: Program, ui: ReactElement): RenderResult =>
  renderProgram(
    program,
    <EngineProvider profile={PROFILE} terms={term} records={RECORDS}>
      {ui}
    </EngineProvider>
  );

/** Clicks a button by its name (a dialog's "Kapat": its footer's, not its corner's) and lets the answers come. */
const press = async (name: string | RegExp): Promise<void> => {
  await act(async () => {
    const buttons = screen.getAllByRole("button", { name });
    fireEvent.click(buttons.at(-1) as HTMLElement);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const type = (label: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

export {
  press,
  PROFILE,
  programWith,
  RECORDS,
  refusal,
  renderEngine,
  renderProgram,
  type,
};
