import { FirstRun, PatternState } from "@handijitcom/app-kit/react";
import {
  COMPANY_CHANNELS,
  FIRST_RUN_CHANNELS,
  SAMPLE_CHANNELS,
} from "@handijitcom/engine-kit";
import type { GlyphName } from "@handijitcom/program-identity";
import { ProgramLogo } from "@handijitcom/program-identity/react";
import {
  Checkbox,
  Field,
  FormGrid,
  FormGridItem,
  Input,
  RadioCard,
  toast,
} from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { withOwnTexts } from "../own-texts";
import type { OwnTexts } from "../own-texts";
import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";

/** An operation's call, a refusal thrown. */
type Call = <T>(channel: string, input?: unknown) => Promise<T>;

/**
 * The setup choice (ORTAK §8): the kind of the business, asked once at the first start; it picks
 * the words, the ready lists and the menu.
 */
type FirstStartSetup = {
  /** The step's name ("İşletmenin türü"). */
  readonly label: string;
  readonly description?: string;
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
    readonly description?: string;
  }[];
  /** Several may be chosen (a salon that is also a spa). Default one. */
  readonly multiple?: boolean;
  /** Chosen at the start. Without it the choice must be made: the first start cannot be skipped. */
  readonly initial?: readonly string[];
  /** Keeps the choice and brings what it opens, through the engine's operation. */
  readonly save: (chosen: readonly string[], call: Call) => Promise<unknown>;
};

const FIRST_START_TEXTS = Object.freeze({
  company: "Firma",
  companyLead:
    "Fişlerde ve faturalarda firmanızın adı yazar. Sonra Ayarlar > Firma'dan değiştirebilirsiniz.",
  companyName: "Firma adı",
  companyMissing: "Firmanızın adını yazın.",
  sample: "Örnek veri",
  sampleLead:
    "Programı örnek kayıtlarla tanıyabilirsiniz; örnekler tek adımda silinir.",
  withSample: "Örnek veriyle başla",
  withSampleHint: (objects: string) => `Örnek ${objects} eklenir.`,
  empty: "Boş başla",
  emptyHint: "Kendi kayıtlarınızı girersiniz.",
  chooseOne: "Birini seçin.",
  chooseSome: "En az birini seçin.",
});

type Channels = {
  readonly firstRun?: string;
  readonly firstRunDone?: string;
  readonly saveCompany?: string;
  readonly loadSample?: string;
};

type FirstStartProps = {
  /** The program's name and its logo's pictogram, as `ProgramFrame` has them. */
  name: string;
  glyph: GlyphName;
  /** What the sample adds, in a sentence ("müşteriler, araçlar ve işler"). */
  objects: string;
  /** `ProgramFrame`'s `firstRun` hands it. */
  done: () => void;
  setup?: FirstStartSetup;
  /** Default engine-kit's. */
  channels?: Channels;
  texts?: OwnTexts<typeof FIRST_START_TEXTS>;
};

type Answers = {
  readonly chosen: readonly string[];
  readonly company: string;
  readonly isSample: boolean;
};

/** What is missing, by the name the field has: "Kurum adını yazın.". */
const missingText = (
  words: Required<OwnTexts<typeof FIRST_START_TEXTS>>
): string => {
  const { companyMissing, companyName } = words;
  if (
    companyMissing !== FIRST_START_TEXTS.companyMissing ||
    companyName === FIRST_START_TEXTS.companyName
  )
    return companyMissing;
  return companyName.endsWith("adı")
    ? `${companyName}nı yazın.`
    : `${companyName} boş bırakılamaz.`;
};

/** A choice's name over what it means. */
const Choice = ({
  label,
  children,
}: {
  label: string;
  children: string | undefined;
}): ReactElement => (
  <span className="hd-first-run__choice">
    <strong>{label}</strong>
    {children !== undefined && <span>{children}</span>}
  </span>
);

const Steps = ({
  name,
  glyph,
  objects,
  done,
  setup,
  names,
  words,
}: Omit<FirstStartProps, "channels" | "texts"> & {
  names: Required<Channels>;
  words: Required<OwnTexts<typeof FIRST_START_TEXTS>>;
}): ReactElement => {
  const client = useProgramClient();
  const [answers, setAnswers] = useState<Answers>({
    chosen: setup?.initial ?? [],
    company: "",
    isSample: true,
  });
  const { chosen, company, isSample } = answers;
  const [isNameMissing, setNameMissing] = useState(false);
  const change = (patch: Partial<Answers>): void =>
    setAnswers((current) => ({ ...current, ...patch }));
  // What an earlier try finished is not done again: a sample is loaded once.
  const finished = useRef(new Map<string, string>());
  const once = async (
    step: string,
    value: unknown,
    run: () => Promise<unknown>
  ): Promise<void> => {
    const key = JSON.stringify(value);
    if (finished.current.get(step) === key) return;
    await run();
    finished.current.set(step, key);
  };
  const finish = async (given: Answers): Promise<void> => {
    if (setup !== undefined)
      await once("setup", given.chosen, () =>
        setup.save(given.chosen, client.run)
      );
    const typed = given.company.trim();
    if (typed !== "")
      await once("company", typed, () =>
        client.run(names.saveCompany, { name: typed })
      );
    if (given.isSample)
      await once("sample", true, () => client.run(names.loadSample));
    await client.run(names.firstRunDone);
    done();
  };
  const maySkip = setup === undefined || setup.initial !== undefined;
  return (
    <FirstRun
      programName={name}
      logo={<ProgramLogo glyph={glyph} size={40} label={`${name} logosu`} />}
      {...(maySkip
        ? {
            onSkip: () => {
              finish({
                chosen: setup?.initial ?? [],
                company: "",
                isSample: false,
              }).catch((error: unknown) => {
                toast.error(sayError(error));
              });
            },
          }
        : {})}
      onFinish={() => finish(answers)}
      isDirty={company.trim() !== ""}
      steps={[
        ...(setup === undefined
          ? []
          : [
              {
                id: "setup",
                label: setup.label,
                ...(setup.description === undefined
                  ? {}
                  : { description: setup.description }),
                validate: () =>
                  chosen.length > 0
                    ? null
                    : setup.multiple === true
                      ? words.chooseSome
                      : words.chooseOne,
                render: () => (
                  <FormGrid className="hd-first-run__choices">
                    {setup.options.map((option) => (
                      <FormGridItem key={option.value} span={6}>
                        {setup.multiple === true ? (
                          <Checkbox
                            label={option.label}
                            {...(option.description === undefined
                              ? {}
                              : { hint: option.description })}
                            checked={chosen.includes(option.value)}
                            onChange={(event) =>
                              change({
                                chosen: event.target.checked
                                  ? [...chosen, option.value]
                                  : chosen.filter(
                                      (value) => value !== option.value
                                    ),
                              })
                            }
                          />
                        ) : (
                          <RadioCard
                            name="setup"
                            value={option.value}
                            isSelected={chosen.includes(option.value)}
                            onChange={(value) => change({ chosen: [value] })}
                          >
                            <Choice label={option.label}>
                              {option.description}
                            </Choice>
                          </RadioCard>
                        )}
                      </FormGridItem>
                    ))}
                  </FormGrid>
                ),
              },
            ]),
        {
          id: "company",
          label: words.company,
          description: words.companyLead,
          // Without it every slip and invoice would carry the file's stand-in name.
          validate: () => {
            const isMissing = company.trim() === "";
            setNameMissing(isMissing);
            return isMissing ? missingText(words) : null;
          },
          render: () => (
            <FormGrid>
              <FormGridItem span={12}>
                <Field
                  label={words.companyName}
                  isRequired
                  error={isNameMissing ? missingText(words) : undefined}
                >
                  {(props) => (
                    <Input
                      {...props}
                      value={company}
                      onChange={(event) => {
                        setNameMissing(false);
                        change({ company: event.target.value });
                      }}
                    />
                  )}
                </Field>
              </FormGridItem>
            </FormGrid>
          ),
        },
        {
          id: "sample",
          label: words.sample,
          description: words.sampleLead,
          render: () => (
            <FormGrid className="hd-first-run__choices">
              {(
                [
                  [true, words.withSample, words.withSampleHint(objects)],
                  [false, words.empty, words.emptyHint],
                ] as const
              ).map(([value, label, hint]) => (
                <FormGridItem key={String(value)} span={6}>
                  <RadioCard
                    name="sample"
                    value={value ? "sample" : "empty"}
                    isSelected={isSample === value}
                    onChange={() => change({ isSample: value })}
                  >
                    <Choice label={label}>{hint}</Choice>
                  </RadioCard>
                </FormGridItem>
              ))}
            </FormGrid>
          ),
        },
      ]}
    />
  );
};

/**
 * A program's first start (7.2, for `ProgramFrame`'s `firstRun`): the kind of business when the
 * program has one, the company's name, and whether to begin with the sample. A file that was
 * started already, or that has records of its own (a restored backup), passes it at once; one that
 * cannot be read says so and is tried again.
 */
const FirstStart = ({
  channels,
  texts,
  ...props
}: FirstStartProps): ReactElement | null => {
  const names: Required<Channels> = {
    firstRun: FIRST_RUN_CHANNELS.get,
    firstRunDone: FIRST_RUN_CHANNELS.done,
    saveCompany: COMPANY_CHANNELS.save,
    loadSample: SAMPLE_CHANNELS.load,
    ...channels,
  };
  const client = useProgramClient();
  const load = useLoad(
    () => client.run<{ due: boolean }>(names.firstRun),
    [names.firstRun]
  );
  const isPast = load.data?.due === false;
  const { done } = props;
  const latest = useRef(done);
  useEffect(() => {
    latest.current = done;
  });
  useEffect(() => {
    if (isPast) latest.current();
  }, [isPast]);
  if (load.error !== null)
    return (
      <main className="hd-first-run">
        <PatternState error={load.error} onRetry={load.reload}>
          {null}
        </PatternState>
      </main>
    );
  if (load.data === null || isPast) return null;
  return (
    <Steps
      {...props}
      names={names}
      words={withOwnTexts(FIRST_START_TEXTS, texts)}
    />
  );
};

export type { FirstStartProps, FirstStartSetup };
export { FIRST_START_TEXTS, FirstStart };
