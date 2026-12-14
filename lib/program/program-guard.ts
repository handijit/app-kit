import {
  createTrialGuard,
  describeTrialUsage,
  trialRefusal,
} from "@handijitcom/engine-kit";
import type {
  LicenseLike,
  Refusal,
  TrialCounters,
  TrialRule,
} from "@handijitcom/engine-kit";

/** The subscription as the guard reads it: engine-kit's licence and the limits of its state. */
type GuardLicense = LicenseLike & {
  readonly getState: () => {
    readonly limits: Readonly<Record<string, number>>;
  };
};

/** How the guard counts: the data process answers every counter it knows. */
type GuardUsage = () => Promise<Readonly<Record<string, number>>>;

/** Options of `createProgramGuard`. */
type ProgramGuardOptions = {
  readonly license: GuardLicense;
  /** The program's trial counters (`defineTrialCounters`, an engine's with its sector's). */
  readonly counters: TrialCounters;
  /** Every channel that writes: refused while no licence is in force (ORTAK section 11). */
  readonly writes: Iterable<string>;
  /**
   * Which counters a write counts toward, by channel (`recordTrialRules` of each record). An
   * `:import-commit` rule is not refused at the limit: the import adds what the trial leaves.
   */
  readonly rules?: Readonly<Record<string, TrialRule>>;
  /** The data process's counts (`createTrialUsage`). */
  readonly usage: GuardUsage;
};

/** One counter with a limit, as the trial's corner shows it. */
type TrialUsageLine = {
  readonly key: string;
  readonly label: string;
  readonly used: number;
  readonly max: number;
};

/** The trial and the read-only mode in main, in front of every page call. */
type ProgramGuard = {
  /** Null: the call may go ahead; else the refusal it answers with. */
  readonly check: (channel: string, input?: unknown) => Promise<Refusal | null>;
  /** The input an import commit gets: at most the new records the trial leaves (`maxCreates`). */
  readonly limitImport: (channel: string, input: unknown) => Promise<unknown>;
  /** The counters the licence limits, with their use. */
  readonly usage: () => Promise<TrialUsageLine[]>;
};

const IMPORT_COMMIT = ":import-commit";

/**
 * The counters' values in an operation's answer: the value itself, or inside `{ ok: true, value }`;
 * a refusal or anything else counts nothing.
 */
const countsOf = (answer: unknown): Readonly<Record<string, number>> => {
  if (typeof answer !== "object" || answer === null) return {};
  const wrapped = answer as { ok?: unknown; value?: unknown };
  if (wrapped.ok === false) return {};
  if (wrapped.ok === true)
    return typeof wrapped.value === "object" && wrapped.value !== null
      ? (wrapped.value as Record<string, number>)
      : {};
  return answer as Record<string, number>;
};

/**
 * A program's trial guard (ORTAK section 11) over engine-kit's `createTrialGuard`: while no
 * licence is in force every write is refused `NOT_ENTITLED` and nothing else (reading, reports,
 * backups and exports stay open); during the trial a counted write is refused `LIMIT_REACHED`
 * once its counter has reached the licence's limit, and an import commit adds at most what the
 * trial leaves.
 */
const createProgramGuard = ({
  license,
  counters,
  writes,
  rules = {},
  usage,
}: ProgramGuardOptions): ProgramGuard => {
  const guard = createTrialGuard({
    counters,
    license,
    writes: new Set(writes),
    rules: Object.fromEntries(
      Object.entries(rules).filter(
        ([channel]) => !channel.endsWith(IMPORT_COMMIT)
      )
    ),
    usage: async (keys) => {
      const counted = await usage();
      return Object.fromEntries(keys.map((key) => [key, counted[key] ?? 0]));
    },
  });
  return {
    check: async (channel, input) => {
      const verdict = await guard.check(channel, input);
      return verdict.ok ? null : trialRefusal(verdict);
    },
    limitImport: async (channel, input) => {
      const rule = rules[channel];
      if (!channel.endsWith(IMPORT_COMMIT) || rule === undefined) return input;
      const keys = [(await rule(input)) ?? []].flat();
      const { limits } = license.getState();
      const limited = keys.filter((key) => limits[key] !== undefined);
      if (limited.length === 0) return input;
      const used = await guard.usage(limited);
      const left = Math.min(
        ...limited.map((key) =>
          Math.max(0, (limits[key] as number) - (used[key] as number))
        )
      );
      return { ...(input as object), maxCreates: left };
    },
    usage: async () =>
      describeTrialUsage({
        counters,
        usage: await guard.usage(),
        limits: license.getState().limits,
      }).flatMap(({ key, label, used, max }) =>
        max === null ? [] : [{ key, label, used, max }]
      ),
  };
};

export type { GuardLicense, ProgramGuard, ProgramGuardOptions, TrialUsageLine };
export { countsOf, createProgramGuard };
