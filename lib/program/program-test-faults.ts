import type { DataClient } from "@handijitcom/data/electron";

import {
  TEST_FAULTS_KEY,
  TEST_OPENED_LINKS_KEY,
  TEST_UNSAVED_KEY,
} from "@handijitcom/app-kit";
import type { TestFault, TestUnsavedAnswer } from "@handijitcom/app-kit";

/** A local build's fault switch board: which data channels fail or hang for a test. */
type TestFaults = {
  /** Makes `channel` fail or hang from its next call on; null clears it (a hang then answers). */
  readonly set: (channel: string, fault: TestFault | null) => void;
  /** Clears every fault; the hanging calls go on to the data process. */
  readonly clear: () => void;
  /** The data client with the faults in front of its channel calls. */
  readonly wrap: (data: DataClient) => DataClient;
};

/**
 * The error and loading states of a screen on demand (TASARIM section 12: every state is
 * photographed and checked): with the build target's test hooks a test sets a data channel to
 * fail (the screen's error state) or hang (its loading state) from Playwright's main-process
 * `evaluate` (`setProgramTestFault`). Nothing of it is reachable from a page, and a production
 * build never creates it.
 */
const createTestFaults = (): TestFaults => {
  const faults = new Map<string, TestFault>();
  let release: Array<() => void> = [];
  const releaseAll = (): void => {
    const waiting = release;
    release = [];
    for (const resume of waiting) resume();
  };
  return {
    set: (channel, fault) => {
      if (fault === null) faults.delete(channel);
      else faults.set(channel, fault);
      if (fault !== "hang") releaseAll();
    },
    clear: () => {
      faults.clear();
      releaseAll();
    },
    wrap: (data) => ({
      ...data,
      request: async <T>(request: Parameters<DataClient["request"]>[0]) => {
        const channel =
          request.type === "op"
            ? (request as { channel: string }).channel
            : null;
        const fault = channel === null ? undefined : faults.get(channel);
        if (fault === "fail")
          throw new Error(`Test arızası: ${channel as string}`);
        if (fault === "hang")
          await new Promise<void>((resume) => {
            release.push(resume);
          });
        return data.request<T>(request);
      },
    }),
  };
};

/** Puts the switch board where a test's main-process `evaluate` finds it. */
const installTestFaults = (faults: TestFaults): void => {
  (globalThis as Record<string, unknown>)[TEST_FAULTS_KEY] = faults;
};

/**
 * A local build's opener (7.1): the link is kept where `programOpenedLinks` reads it, and nothing
 * is opened.
 */
const recordOpenedLink = async (url: string): Promise<void> => {
  const host = globalThis as Record<string, unknown>;
  host[TEST_OPENED_LINKS_KEY] = [
    ...((host[TEST_OPENED_LINKS_KEY] as readonly string[] | undefined) ?? []),
    url,
  ];
};

/**
 * A local build's answer to the question before unsaved work is dropped (8.1): what a test set with
 * `answerUnsavedWork`, else to leave, so no run waits for a dialog of the operating system.
 * Undefined: the test asked for the dialog itself.
 */
const testUnsavedAnswer = (): boolean | undefined => {
  const answer = (globalThis as Record<string, unknown>)[TEST_UNSAVED_KEY] as
    TestUnsavedAnswer | undefined;
  return answer === "ask" ? undefined : answer !== "stay";
};

export type { TestFaults };
export {
  createTestFaults,
  installTestFaults,
  recordOpenedLink,
  testUnsavedAnswer,
};
