import type { ReactNode } from "react";
import { useReadOnly } from "@handijitcom/app-kit/react";

import { useLoad } from "../use-load";
import { useEngine } from "./engine-provider";

type DayStartProps = {
  /** The write that brings the file to today; asked again the same day it does nothing. */
  readonly channel: string;
  /** What is said once the wait is a long one. */
  readonly text?: string;
  readonly children: ReactNode;
};

/**
 * What a new day brings (reminders that came due, rents, calls) is written before the first screen
 * reads it, so its numbers are not those of yesterday. Goes under `EngineProvider`, around the
 * screens; the program's scheduler runs the same channel for a file left open overnight. A
 * read-only program writes nothing, and a day that could not be prepared does not keep the
 * screens closed: the scheduler reports it.
 */
const DayStart = ({
  channel,
  text = "Gün hazırlanıyor…",
  children,
}: DayStartProps): ReactNode => {
  const { call } = useEngine();
  const isReadOnly = useReadOnly() !== null;
  const { data, error } = useLoad(
    async () => (isReadOnly ? true : [await call(channel, {})]),
    [channel, isReadOnly]
  );
  if (data !== null || error !== null) return children;
  return (
    <p className="hd-day-start" role="status">
      {text}
    </p>
  );
};

export type { DayStartProps };
export { DayStart };
