import { EngineError } from "@handijitcom/engine-kit";

import { refusalOf } from "./refusal-of";

/** The part of the data process's client main's operations use (`program.data`). */
type OperationData = {
  readonly request: <T>(request: {
    type: "op";
    channel: string;
    input?: unknown;
    actorId: null;
  }) => Promise<T>;
};

/**
 * One of the data process's operations as main calls it: a hand-written operation's value, a
 * record channel's answer as it is (`{ ok: true, row }`, a list's page); a refusal thrown as the
 * engine's error (its code, fields and details kept).
 */
type OperationCall = <T = unknown>(
  channel: string,
  input?: unknown
) => Promise<T>;

type Answer = {
  readonly ok?: boolean;
  readonly value?: unknown;
  readonly code?: string;
  readonly message?: string;
  readonly fields?: readonly { field: string; message: string }[];
  readonly details?: ConstructorParameters<typeof EngineError>[2] extends
    { details?: infer D } | undefined
    ? D
    : never;
};

/** An operation call over the data process's client: a setup, a job, a main-side handler. */
const createOperationCall =
  (data: OperationData): OperationCall =>
  async <T>(channel: string, input?: unknown): Promise<T> => {
    const answer = await data
      .request<Answer>({ type: "op", channel, input, actorId: null })
      .catch((error: unknown): Answer => {
        // A refusal thrown by the data process (a `ServiceError`) is the same refusal.
        const refusal = refusalOf(error);
        if (refusal === null) throw error;
        return refusal;
      });
    if (answer?.ok === false)
      throw new EngineError<string>(
        answer.message ?? channel,
        answer.code ?? "INVALID",
        { fields: [...(answer.fields ?? [])], details: answer.details ?? {} }
      );
    return (
      answer?.ok === true && "value" in answer ? answer.value : answer
    ) as T;
  };

export type { OperationCall, OperationData };
export { createOperationCall };
