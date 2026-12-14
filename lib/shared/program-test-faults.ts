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

export type { MainEvaluator, TestFault };
export { setProgramTestFault, TEST_FAULTS_KEY };
