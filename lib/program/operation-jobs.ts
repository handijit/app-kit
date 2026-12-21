import type { Job } from "@handijitcom/app-kit/main";

import { createOperationCall } from "./operation-call";
import type { OperationData } from "./operation-call";

/** A scheduled job that is one operation of the data process. */
type OperationJob = {
  /** The operation, and the job's id. */
  readonly channel: string;
  /** Its name for people ("Hatırlatma taraması"). */
  readonly label: string;
  readonly schedule: Job["schedule"];
  /** The module it belongs to: a program without the module has no such job. */
  readonly module?: string;
  /** The operation's input. Default `{}`. */
  readonly input?: unknown;
  /** Run at every start too, so a computer closed at the hour misses nothing. Default true. */
  readonly runAtStart?: boolean;
};

/**
 * Jobs for app-kit's scheduler (`startProgram`'s `jobs`) out of the engine's operations: each
 * asks the data process for its operation and fails with the refusal's sentence. The operation
 * keeps its own unique key, so running twice writes once. `modules` leaves out the jobs of the
 * modules the program does not have.
 */
const createOperationJobs = (
  data: OperationData,
  specs: readonly OperationJob[],
  modules?: readonly string[]
): Job[] => {
  const call = createOperationCall(data);
  return specs
    .filter(
      (spec) =>
        spec.module === undefined ||
        modules === undefined ||
        modules.includes(spec.module)
    )
    .map((spec) => ({
      id: spec.channel,
      label: spec.label,
      schedule: spec.schedule,
      runAtStart: spec.runAtStart ?? true,
      run: () => call(spec.channel, spec.input ?? {}),
    }));
};

export type { OperationJob };
export { createOperationJobs };
