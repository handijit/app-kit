/** A data channel's test fault: `fail` shows the screen's error state, `hang` its loading state. */
type TestFault = "fail" | "hang";

/** Where a local build's main process keeps its fault switch board (`startProgram`, test hooks). */
const TEST_FAULTS_KEY = "__handijitTestFaults";

/** The part of Playwright's `ElectronApplication` the helper uses. */
type MainEvaluator = {
  readonly evaluate: <R, A>(
    run: (electron: unknown, arg: A) => R | Promise<R>,
    arg: A
  ) => Promise<R>;
};

/**
 * Sets (or with null clears) a data channel's fault in a running local build, from a test
 * (`await setProgramTestFault(app, "order:list", "fail")`). Refuses when the build has no test
 * hooks, so a test never photographs a state it did not cause.
 */
const setProgramTestFault = async (
  app: MainEvaluator,
  channel: string,
  fault: TestFault | null
): Promise<void> => {
  const installed = await app.evaluate(
    (
      _electron,
      arg: { key: string; channel: string; fault: TestFault | null }
    ) => {
      const board = (globalThis as Record<string, unknown>)[arg.key] as
        { set: (channel: string, fault: TestFault | null) => void } | undefined;
      if (board === undefined) return false;
      board.set(arg.channel, arg.fault);
      return true;
    },
    { key: TEST_FAULTS_KEY, channel, fault }
  );
  if (!installed)
    throw new Error(
      "The program has no test faults: build it with the test hooks (a local target)."
    );
};

/**
 * Where a local build's main process keeps the links it would have handed to the operating
 * system (7.1: WhatsApp's), instead of opening them: a test run never starts another program.
 */
const TEST_OPENED_LINKS_KEY = "__handijitOpenedLinks";

/** The links a running local build would have opened so far, oldest first (a test's check). */
const programOpenedLinks = async (
  app: MainEvaluator
): Promise<readonly string[]> =>
  app.evaluate(
    (_electron, key: string) => [
      ...(((globalThis as Record<string, unknown>)[key] as
        readonly string[] | undefined) ?? []),
    ],
    TEST_OPENED_LINKS_KEY
  );

/** What a local build answers when closing would drop unsaved work; `ask` shows the dialog. */
type TestUnsavedAnswer = "ask" | "leave" | "stay";

/** Where a local build's main process keeps the test's answer. */
const TEST_UNSAVED_KEY = "__handijitUnsavedAnswer";

/**
 * Answers the question before unsaved work is dropped, in a running local build (8.1). Without it
 * a test's program closes without asking.
 */
const answerUnsavedWork = async (
  app: MainEvaluator,
  answer: TestUnsavedAnswer
): Promise<void> => {
  await app.evaluate(
    (_electron, arg: { key: string; answer: TestUnsavedAnswer }) => {
      (globalThis as Record<string, unknown>)[arg.key] = arg.answer;
    },
    { key: TEST_UNSAVED_KEY, answer }
  );
};

export type { MainEvaluator, TestFault, TestUnsavedAnswer };
export {
  answerUnsavedWork,
  programOpenedLinks,
  setProgramTestFault,
  TEST_FAULTS_KEY,
  TEST_OPENED_LINKS_KEY,
  TEST_UNSAVED_KEY,
};
