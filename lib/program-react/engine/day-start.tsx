import type { ProgramClient } from "@handijitcom/app-kit";
import { useReadOnly } from "@handijitcom/app-kit/react";
import { useContext } from "react";
import type { ReactNode } from "react";

import { RestoreContext } from "../program-context";
import { useLoad } from "../use-load";
import { useEngine } from "./engine-provider";

type DayStartProps = {
  /** The write that brings the file to today; asked again the same day it does nothing. */
  readonly channel: string;
  /** What is said once the wait is a long one. */
  readonly text?: string;
  readonly children: ReactNode;
};

/** What was prepared, for every tab of the program: the runs by round, the files that are ready. */
type Preparings = {
  readonly runs: Map<string, Promise<unknown>>;
  readonly ready: Set<string>;
};

const preparings = new WeakMap<ProgramClient, Preparings>();

const preparingsOf = (client: ProgramClient): Preparings => {
  const known = preparings.get(client) ?? { runs: new Map(), ready: new Set() };
  preparings.set(client, known);
  return known;
};

/**
 * What a new day brings (reminders that came due, rents, calls) is written before the first screen
 * reads it, so its numbers are not those of yesterday. Goes under `EngineProvider`, around the
 * screens; the program's scheduler runs the same channel for a file left open overnight. A
 * program with tabs prepares it once, not in every tab (8.35), and again when the data is read again. A
 * read-only program writes nothing, and a day that could not be prepared does not keep the
 * screens closed: the scheduler reports it.
 */
const DayStart = ({
  channel,
  text = "Gün hazırlanıyor…",
  children,
}: DayStartProps): ReactNode => {
  const { call, client } = useEngine();
  const isReadOnly = useReadOnly() !== null;
  const { round, file } = useContext(RestoreContext);
  const { runs, ready } = preparingsOf(client);
  const dayOfFile = JSON.stringify([channel, file]);
  const { data, error } = useLoad(async () => {
    if (isReadOnly) return true;
    const key = JSON.stringify([channel, round]);
    const run = runs.get(key) ?? call(channel, {});
    runs.set(key, run);
    try {
      await run;
    } catch (failure) {
      // The next tab tries it again.
      runs.delete(key);
      throw failure;
    }
    ready.add(dayOfFile);
    return true;
  }, [channel, isReadOnly]);
  const isReady = isReadOnly || ready.has(dayOfFile);
  if (isReady || data !== null || error !== null) return children;
  return (
    <p className="hd-day-start" role="status">
      {text}
    </p>
  );
};

export type { DayStartProps };
export { DayStart };
