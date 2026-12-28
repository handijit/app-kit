/** The requests that wait for their answer, and the moment none does. */
type InFlight = {
  /** Counts a request until it is answered, refused or lost; gives it back as it is. */
  readonly track: <T>(request: Promise<T>) => Promise<T>;
  readonly isBusy: () => boolean;
  /**
   * Resolves once nothing waits and what an answer changed had the time to be drawn, one request
   * following another included; at the latest after `limitMs`, whatever still waits.
   */
  readonly settled: () => Promise<void>;
};

type InFlightOptions = {
  /** Nothing may wait in two looks this far apart. */
  readonly pauseMs?: number;
  readonly limitMs?: number;
};

/** The longest a user's press waits for a save under way before they are asked after all. */
const LIMIT_MS = 2000;
const PAUSE_MS = 15;

const createInFlight = ({
  pauseMs = PAUSE_MS,
  limitMs = LIMIT_MS,
}: InFlightOptions = {}): InFlight => {
  const waiting = new Set<object>();
  return {
    track: (request) => {
      const mark = {};
      waiting.add(mark);
      const done = (): void => {
        waiting.delete(mark);
      };
      request.then(done, done);
      return request;
    },
    isBusy: () => waiting.size > 0,
    settled: async () => {
      const looks = Math.ceil(limitMs / pauseMs);
      let quiet = 0;
      for (let look = 0; look < looks && quiet < 2; look += 1) {
        await new Promise((resolve) => setTimeout(resolve, pauseMs));
        quiet = waiting.size === 0 ? quiet + 1 : 0;
      }
    },
  };
};

/** The page's own requests to the data process (`createProgramClient`): a save is one of them. */
const pageRequests = createInFlight();

export type { InFlight };
export { createInFlight, pageRequests };
