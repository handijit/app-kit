import type { ProgramClient } from "@handijitcom/app-kit";
import type {
  AnyRecordDefinition,
  TermLookup,
} from "@handijitcom/app-kit/records";
import { recordChannelNames } from "@handijitcom/engine-kit";
import type { ProgramProfile, RecordDefinition } from "@handijitcom/engine-kit";
import { createContext, useContext, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";

import { useProgramClient } from "../program-context";
import { PrintoutProvider, usePrintouts } from "./printouts";
import type { Printouts } from "./printouts";

/** What an engine tells its screens of the program. */
type EngineSource<Profile extends ProgramProfile> = {
  readonly profile: Profile;
  /** The engine's words with the sector's over them (`createTerms(…).lookup(sector)`). */
  readonly terms: TermLookup;
  /** The engine's record definitions, for its lists, dialogs and imports. */
  readonly records: readonly AnyRecordDefinition[];
};

/** What every screen of an engine reaches. */
type Engine<Profile extends ProgramProfile = ProgramProfile> =
  EngineSource<Profile> &
    Printouts & {
      readonly client: ProgramClient;
      /** An operation's value; a refusal throws `ProgramRefusalError`. */
      readonly call: <T>(channel: string, input?: unknown) => Promise<T>;
      /** A word of the engine as the sector says it ("İş emri", "Araç"). */
      readonly term: (key: string) => string;
      /** The same word inside a sentence ("iş emri", "aracı"). */
      readonly lower: (key: string) => string;
      /** Whether the program has a module (its profile's, fixed at build time). */
      readonly has: (module: Profile["modules"][number]) => boolean;
      /** A record's definition by its id or its channels' base (`party.account`). */
      readonly recordOf: (record: string) => AnyRecordDefinition | undefined;
    };

const EngineContext = createContext<Engine | null>(null);

const baseOf = (definition: AnyRecordDefinition): string =>
  (
    recordChannelNames(definition as unknown as RecordDefinition).list as string
  ).slice(0, -":list".length);

const Provider = <Profile extends ProgramProfile>({
  profile,
  terms,
  records,
  children,
}: EngineSource<Profile> & { children: ReactNode }): ReactElement => {
  const client = useProgramClient();
  const printouts = usePrintouts();
  const value = useMemo((): Engine<Profile> => {
    const term = (key: string): string => terms(key) ?? key;
    return {
      profile,
      terms,
      records,
      ...printouts,
      client,
      call: (channel, input) => client.run(channel, input),
      term,
      lower: (key) => term(key).toLocaleLowerCase("tr-TR"),
      has: (module) => profile.modules.includes(module),
      recordOf: (record) =>
        records.find(
          (definition) =>
            definition.id === record || baseOf(definition) === record
        ),
    };
  }, [client, printouts, profile, records, terms]);
  return (
    <EngineContext.Provider value={value as unknown as Engine}>
      {children}
    </EngineContext.Provider>
  );
};

/**
 * An engine's screens under app-kit's `ProgramFrame` (7.2): the program's client, the sector's
 * words, the profile's modules, the record definitions and the printouts, one place for each. An
 * engine with more to share (its own words, its hooks) wraps this one. Keep `terms` and `records`
 * stable (module constants, `useMemo`).
 */
const EngineProvider = <Profile extends ProgramProfile>({
  children,
  ...source
}: EngineSource<Profile> & { children: ReactNode }): ReactElement => (
  <PrintoutProvider>
    <Provider<Profile> {...source}>{children}</Provider>
  </PrintoutProvider>
);

/** The screens' context; name the engine's own profile (`useEngine<SalonProfile>()`). */
const useEngine = <
  Profile extends ProgramProfile = ProgramProfile,
>(): Engine<Profile> => {
  const value = useContext(EngineContext);
  if (value === null)
    throw new Error("useEngine needs EngineProvider above it.");
  return value as unknown as Engine<Profile>;
};

export type { Engine, EngineSource };
export { EngineProvider, useEngine };
