import type { EngineChannels } from "@handijitcom/engine-kit";

import { createOperationCall } from "./operation-call";
import type { OperationCall } from "./operation-call";
import { createOperationJobs } from "./operation-jobs";
import type { OperationJob } from "./operation-jobs";
import type { ProgramOptions } from "./start-program";

/** What an engine says of itself to a program's start. */
type EngineStartOptions = {
  /** The engine's channel lists (`engineChannels()` of engine-kit). */
  readonly channels: Pick<EngineChannels, "all" | "writes" | "internal">;
  /** The engine's own main-side channels that write (`attachments:add`). */
  readonly mainWrites?: readonly string[];
  /** The engine's scheduled operations. */
  readonly jobs?: readonly OperationJob[];
  /** The program's modules; a job of another module is left out. */
  readonly modules?: readonly string[];
  /** The program's install in the company's file; it runs at every start and keeps its own mark. */
  readonly setup?: (call: OperationCall) => Promise<void>;
};

/**
 * An engine's part of `startProgram`'s options: the page's channels (all but the internal ones),
 * those that write (refused while the license is read-only), the scheduled jobs and the
 * install. An engine's `…ProgramOptions` spreads it beside its own attachments and extension.
 */
const engineProgramOptions = ({
  channels,
  mainWrites = [],
  jobs = [],
  modules,
  setup,
}: EngineStartOptions): Pick<
  ProgramOptions,
  "channels" | "writeChannels" | "jobs" | "setup"
> => {
  const internal = new Set(channels.internal);
  return {
    channels: channels.all.filter((channel) => !internal.has(channel)),
    writeChannels: [...channels.writes, ...mainWrites],
    jobs: (data) => createOperationJobs(data, jobs, modules),
    setup: async (data) => {
      await setup?.(createOperationCall(data));
    },
  };
};

export type { EngineStartOptions };
export { engineProgramOptions };
