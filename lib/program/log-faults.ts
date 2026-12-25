import { refusalOf } from "./refusal-of";

/** The part of the data process's client that is watched. */
type FaultSource = {
  readonly request: <T>(request: never) => Promise<T>;
};

type FaultLog = {
  readonly error: (message: string, context: Record<string, unknown>) => void;
};

/**
 * The data process's client whose faults go to the log with the operation's name and the error's own
 * text: the page hears a general sentence, so the log is the only place that tells what broke. A
 * refusal is an answer and is not logged; the input never is, it may hold a customer's data.
 */
const logFaults = <Client extends FaultSource>(
  client: Client,
  log: FaultLog
): Client => ({
  ...client,
  request: async <T>(request: never): Promise<T> => {
    try {
      return await client.request<T>(request);
    } catch (error) {
      if (refusalOf(error) === null) {
        const { type, channel = type } = request as {
          type: string;
          channel?: string;
        };
        log.error("An operation failed", {
          operation: channel,
          cause: String(error),
        });
      }
      throw error;
    }
  },
});

export { logFaults };
