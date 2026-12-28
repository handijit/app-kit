import { failureText } from "@handijitcom/app-kit";
import { Page, useInShell, Wizard } from "@handijitcom/app-kit/react";
import type {
  AcceptedAnswers,
  FormRead,
  WizardStep,
} from "@handijitcom/app-kit/react";
import { suggestMapping } from "@handijitcom/data";
import type { ImportField } from "@handijitcom/data";
import { ENGINE_KIT_TEXTS, recordImportFields } from "@handijitcom/engine-kit";
import {
  Alert,
  Button,
  Field,
  Select,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useAppKit } from "@handijitcom/app-kit/react";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { ImportSheet } from "../client";
import type {
  RecordClient,
  AnyRecordDefinition,
  RecordDefinition,
  RecordImportReport,
  RecordImportRequest,
} from "../definition";
import type { RecordTerms } from "../terms";
import { answered, RecordRefusal } from "../client";
import { useRecordTexts } from "../texts";
import type { RecordTexts } from "../texts";
import { alikeRows, choicesOf, ImportAlike } from "./import-alike";
import type { AlikeAction, AlikeRow } from "./import-alike";

/** 7.3: how an import ended: its rows were written, or taken back with "Geri al". */
type ImportWizardOutcome = "imported" | "undone";

type ImportWizardProps = {
  definition: AnyRecordDefinition;
  terms: RecordTerms;
  client: Pick<RecordClient, "importPreview" | "importCommit" | "importUndo">;
  /** Main's file dialog and sheet reading. */
  pickImport: () => Promise<ImportSheet | null>;
  /** The import was written (or undone): the list reads again. */
  onDone: (outcome: ImportWizardOutcome) => void;
  onCancel: () => void;
  /** Drawn above the steps (7.2: which record is imported). */
  intro?: ReactNode;
};

/** Field key → the index of its column; null: not imported. */
type Mapping = Record<string, number | null>;

/** How many problem rows the preview lists before "ve N satır daha". */
const SHOWN_ERRORS = 50;

/** How many reasons "Geri al" gives for the rows it left. */
const SHOWN_REASONS = 3;

/**
 * The fields an import fills: engine-kit's own list (every writable field, its header texts, a
 * code with a sequence never required), the labels in the sector's terms.
 */
const importFieldsOf = (
  definition: AnyRecordDefinition,
  terms: RecordTerms
): readonly ImportField[] =>
  recordImportFields(definition as RecordDefinition, terms.label);

/** The sheet whose headers match the most fields; the first one of equals. */
const bestSheet = (
  { sheets = [] }: ImportSheet,
  fields: readonly ImportField[]
): number => {
  const fits = sheets.map(
    ({ headers }) =>
      Object.values(suggestMapping(headers, fields)).filter(
        (column) => column !== null
      ).length
  );
  return Math.max(0, fits.indexOf(Math.max(...fits)));
};

/** A sheet's own day or moment (`2026-03-05T14:30:00`) as people write it; other text as it is. */
const shownCell = (cell: string): string => {
  const parts =
    /^(?:(\d{4})-(\d{2})-(\d{2}))?(?:(?:^|T)(\d{2}:\d{2}):\d{2})?$/.exec(cell);
  if (parts === null || cell === "") return cell;
  const [, year, month, day, time] = parts;
  return [year === undefined ? "" : `${day}.${month}.${year}`, time ?? ""]
    .filter((part) => part !== "")
    .join(" ");
};

/** The first value under a column, as the example beside its field. */
const exampleOf = (sheet: ImportSheet, column: number): string => {
  for (const row of sheet.rows) {
    const cell = row[column];
    if (cell !== null && cell !== undefined && String(cell).trim() !== "")
      return shownCell(String(cell).trim());
  }
  return "";
};

/** A sentence about a row's field, as the preview lists it. */
type RowNote = {
  key: string;
  row: number;
  field: string | null;
  message: string;
};

const notesOf = (
  rows: RecordImportReport["rows"],
  notes: "issues" | "warnings"
): RowNote[] =>
  rows.flatMap((row) =>
    row[notes].map((note, index) => ({
      key: `${String(row.row)}:${String(index)}`,
      row: row.row,
      field: note.field === "" ? null : note.field,
      message: note.message,
    }))
  );

/** Every problem of a dry run, one per row and field, in the sheet's order. */
const problemsOf = ({ rows }: RecordImportReport): RowNote[] =>
  notesOf(
    rows.filter(({ action }) => action === "error"),
    "issues"
  );

/** What the import changes or leaves out on the way in (a rounded number) of the rows it writes. */
const warningsOf = ({ rows }: RecordImportReport): RowNote[] =>
  notesOf(
    rows.filter(({ action }) => action === "create" || action === "update"),
    "warnings"
  );

/** The engine's questions of a file as one refusal: a line each, answered together with one yes. */
const questionOf = (
  asks: NonNullable<RecordImportReport["asks"]>
): RecordRefusal =>
  new RecordRefusal({
    code: "INVALID",
    message: asks.map(({ message }) => message).join("\n"),
    // Written back apart by `wordsOf`: a word has no space in it.
    details: { accept: asks.map(({ accept }) => accept).join(" ") },
  });

/** The words said yes to, each once. */
const wordsOf = ({ accept = [] }: AcceptedAnswers): string[] => [
  ...new Set(accept.flatMap((said) => said.split(" "))),
];

/** Why "Geri al" left rows: one line per reason with its count, the commonest first. */
const skippedLines = (
  skipped: readonly { reason: string }[],
  words: RecordTexts["importing"],
  count: (value: number) => string
): ReactNode => {
  if (skipped.length === 0) return undefined;
  const reasons = new Map<string, number>();
  for (const { reason } of skipped)
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  const sorted = [...reasons].sort(([, a], [, b]) => b - a);
  const lines = sorted
    .slice(0, SHOWN_REASONS)
    .map(([reason, rows]) =>
      reason === ENGINE_KIT_TEXTS.importChanged
        ? words.undoSkipped(count(rows))
        : words.undoSkipped(count(rows), reason)
    );
  const rest = sorted
    .slice(SHOWN_REASONS)
    .reduce((sum, [, rows]) => sum + rows, 0);
  if (rest > 0) lines.push(words.moreAlike(count(rest)));
  return lines.map((line) => <div key={line}>{line}</div>);
};

/** The preview's list of what it says of the rows, the first of a long one. */
const RowNotes = ({
  title,
  notes,
  tone,
  rowOf,
  moreOf,
}: {
  title: string;
  notes: readonly RowNote[];
  tone: "errors" | "warnings";
  rowOf: (note: RowNote) => string;
  moreOf: (count: number) => string;
}): ReactElement => (
  <section className={`hd-record-import__${tone}`} aria-label={title}>
    <h3 className="hd-record-import__heading">{title}</h3>
    <ul className="hd-record-import__list">
      {notes.slice(0, SHOWN_ERRORS).map((note) => (
        <li key={note.key}>{rowOf(note)}</li>
      ))}
    </ul>
    {notes.length > SHOWN_ERRORS && (
      <p className="hd-record-import__text">
        {moreOf(notes.length - SHOWN_ERRORS)}
      </p>
    )}
  </section>
);

/** The column a picker lists: "B · Ürün adı". */
const columnLabel = (
  index: number,
  header: string,
  untitled: string
): string => {
  let letters = "";
  for (let rest = index; rest >= 0; rest = Math.floor(rest / 26) - 1)
    letters = String.fromCharCode(65 + (rest % 26)) + letters;
  return `${letters} · ${header.trim() === "" ? untitled : header}`;
};

const ImportSteps = ({
  definition,
  terms,
  client,
  pickImport,
  onDone,
  onCancel,
}: Omit<ImportWizardProps, "intro">): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.importing;
  const { locale } = useAppKit();
  const count = (value: number): string => value.toLocaleString(locale);
  const fields = importFieldsOf(definition, terms);
  const [book, setBook] = useState<ImportSheet | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [file, setFile] = useState<ImportSheet | null>(null);
  // Kept by record: a look at another one ("Ne aktarılacak?") does not undo what was matched.
  const [mappings, setMappings] = useState<Readonly<Record<string, Mapping>>>(
    {}
  );
  const mapping =
    mappings[definition.id] ?? suggestMapping(file?.headers ?? [], fields);
  const [preview, setPreview] = useState<RecordImportReport | null>(null);
  /** 8.6: the rows like a record or another row, as the first dry run found them. */
  const [alike, setAlike] = useState<readonly AlikeRow[]>([]);
  const [actions, setActions] = useState<ReadonlyMap<number, AlikeAction>>(
    new Map()
  );
  const [isCounting, setCounting] = useState(false);
  const [isPicking, setPicking] = useState(false);
  const [step, setStep] = useState({ record: definition.id, index: 0 });
  const [problem, setProblem] = useState<string | null>(null);

  /** The chosen sheet becomes the file's own; its columns are matched anew. */
  const read = (picked: ImportSheet, index: number): void => {
    const sheet: ImportSheet = { ...picked, ...picked.sheets?.[index] };
    setSheetIndex(index);
    setFile(sheet);
    setPreview(null);
    setMappings({});
  };

  const pick = (): void => {
    if (isPicking) return;
    setProblem(null);
    setPicking(true);
    pickImport()
      .then((picked) => {
        if (picked === null) return;
        setBook(picked);
        read(picked, bestSheet(picked, fields));
      })
      .catch((cause: unknown) => {
        setProblem(failureText(words.failed, cause));
      })
      .finally(() => setPicking(false));
  };

  /** The step waits: what is on the screen is the last file's, or the last choice's counts. */
  const waits = (
    isLoading: boolean,
    reload: () => void
  ): readonly FormRead[] => [{ isLoading, error: null, reload }];
  const sheets = book?.sheets ?? [];

  const request = (
    sheet: ImportSheet,
    rows: readonly AlikeRow[] = [],
    given: ReadonlyMap<number, AlikeAction> = new Map()
  ): RecordImportRequest => {
    const choices = choicesOf(rows, given);
    return {
      fileName: sheet.fileName,
      rows: sheet.rows,
      mapping,
      ...(sheet.firstRow === undefined ? {} : { firstRow: sheet.firstRow }),
      ...(choices.length === 0 ? {} : { choices }),
    };
  };

  /** A dry run; main's refusal of it is the step's problem, whoever made the client. */
  const dryRun = async (
    input: RecordImportRequest
  ): Promise<RecordImportReport> => answered(await client.importPreview(input));

  /** The dry run, then once more with what is left out by itself: the counts are the commit's. */
  const check = async (sheet: ImportSheet): Promise<void> => {
    const report = await dryRun(request(sheet));
    const rows = alikeRows(report);
    const usual = request(sheet, rows);
    setAlike(rows);
    setActions(new Map());
    setPreview(usual.choices === undefined ? report : await dryRun(usual));
  };

  const change = (next: ReadonlyMap<number, AlikeAction>): void => {
    setCounting(true);
    dryRun(request(file as ImportSheet, alike, next))
      .then((report) => {
        setActions(next);
        setPreview(report);
      })
      .catch((cause: unknown) => {
        toast.error(failureText(words.failed, cause));
      })
      .finally(() => setCounting(false));
  };

  /** What the file calls a row: its title, else its first filled cell. */
  const nameOf = (row: number): string => {
    const { rows, firstRow = 2 } = file as ImportSheet;
    const cells = rows[row - firstRow] as (typeof rows)[number];
    const title = mapping[definition.title];
    const shown = [
      typeof title === "number" ? cells[title] : null,
      ...cells,
    ].find(
      (cell) =>
        cell !== null && cell !== undefined && String(cell).trim() !== ""
    );
    return shownCell(String(shown ?? "").trim());
  };
  const labelOf = (field: string): string =>
    fields.find(({ key }) => key === field)?.label ?? field;
  /** The rows left out, when there are any. */
  const left = ({ skipCount = 0 }: RecordImportReport): string | undefined =>
    skipCount === 0 ? undefined : count(skipCount);

  const missing = (): string[] =>
    fields
      .filter(
        (field) => field.required && (mapping[field.key] ?? null) === null
      )
      .map((field) => field.label);

  const steps: WizardStep[] = [
    {
      id: "file",
      label: words.fileStep,
      description: words.fileDescription,
      render: () => (
        <div className="hd-record-import">
          {/* The operating system's file dialog answers the click (ui's FileUpload marks its
              picker the same): @handijitcom/qa's "button without effect" rule skips it. */}
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={pick}
            data-qa-native=""
          >
            {words.pick}
          </Button>
          {file !== null && (
            <p className="hd-record-import__text">
              {words.picked(file.fileName, count(file.rows.length))}
            </p>
          )}
          {sheets.length > 1 && (
            <Field
              label={words.sheet}
              hint={words.sheetHint(count(sheets.length))}
            >
              {(control) => (
                <Select<string>
                  {...control}
                  label={words.sheet}
                  options={sheets.map(({ name, rows }, index) => ({
                    value: String(index),
                    label: words.picked(name, count(rows.length)),
                  }))}
                  value={String(sheetIndex)}
                  onChange={(next) => read(book as ImportSheet, Number(next))}
                />
              )}
            </Field>
          )}
          {problem !== null && <Alert tone="danger">{problem}</Alert>}
        </div>
      ),
      reads: waits(isPicking, pick),
      validate: () => (file === null ? words.noFile : null),
    },
    {
      id: "mapping",
      label: words.mappingStep,
      description: words.mappingDescription,
      render: () => (
        <div className="hd-record-import">
          <div className="hd-record-import__mapping">
            {fields.map((field) => {
              const column = mapping[field.key] ?? null;
              const example =
                column === null ? "" : exampleOf(file as ImportSheet, column);
              return (
                <Field
                  key={field.key}
                  label={field.label}
                  isRequired={field.required}
                  requiredLabel={texts.form.required}
                  hint={example === "" ? undefined : words.example(example)}
                >
                  {(control) => (
                    <Select<string>
                      {...control}
                      label={words.column(field.label)}
                      options={[
                        { value: "", label: words.unused },
                        ...(file as ImportSheet).headers.map(
                          (header, index) => ({
                            value: String(index),
                            label: columnLabel(index, header, words.untitled),
                          })
                        ),
                      ]}
                      value={column === null ? "" : String(column)}
                      onChange={(next) => {
                        setPreview(null);
                        setMappings((before) => ({
                          ...before,
                          [definition.id]: {
                            ...mapping,
                            [field.key]: next === "" ? null : Number(next),
                          },
                        }));
                      }}
                    />
                  )}
                </Field>
              );
            })}
          </div>
        </div>
      ),
      validate: async () => {
        const absent = missing();
        if (absent.length > 0) return words.missing(absent.join(", "));
        await check(file as ImportSheet);
        return null;
      },
    },
    {
      id: "preview",
      label: words.previewStep,
      description: words.previewDescription,
      render: () => {
        // The mapping step has run the dry run before this step opens.
        const report = preview as RecordImportReport;
        const warnings = warningsOf(report);
        const asks = report.asks ?? [];
        const sentenceOf = ({ row, field, message }: RowNote): string =>
          words.errorRow(
            count(row),
            field === null ? null : labelOf(field),
            message
          );
        return (
          <div className="hd-record-import">
            {/* A file with a wrong row is not written at all: no count is promised for it. */}
            <p className="hd-record-import__summary">
              {report.errorCount > 0
                ? words.hasErrors(count(report.errorCount))
                : words.summary(
                    count(report.createCount),
                    count(report.updateCount),
                    left(report)
                  )}
            </p>
            {report.errorCount > 0 && (
              <RowNotes
                title={words.errors(count(report.errorCount))}
                notes={problemsOf(report)}
                tone="errors"
                rowOf={sentenceOf}
                moreOf={(rest) => words.moreErrors(count(rest))}
              />
            )}
            {asks.length > 0 && (
              <RowNotes
                title={words.asks(count(report.askCount ?? asks.length))}
                notes={asks.map(({ accept, message }) => ({
                  key: accept,
                  row: 0,
                  field: null,
                  message,
                }))}
                tone="warnings"
                rowOf={({ message }) => message}
                moreOf={(rest) => words.moreErrors(count(rest))}
              />
            )}
            {warnings.length > 0 && (
              <RowNotes
                title={words.warnings(
                  count(new Set(warnings.map(({ row }) => row)).size)
                )}
                notes={warnings}
                tone="warnings"
                rowOf={sentenceOf}
                moreOf={(rest) => words.moreErrors(count(rest))}
              />
            )}
            {alike.length > 0 && (
              <ImportAlike
                rows={alike}
                actions={actions}
                labelOf={labelOf}
                nameOf={nameOf}
                onChange={change}
                isBusy={isCounting}
              />
            )}
          </div>
        );
      },
      reads: waits(isCounting, change.bind(null, actions)),
      validate: () => {
        const { errorCount } = preview as RecordImportReport;
        return errorCount > 0 ? words.hasErrors(count(errorCount)) : null;
      },
    },
  ];

  const finish = async (yes: AcceptedAnswers): Promise<void> => {
    const accept = wordsOf(yes);
    // The dry run has found what will be asked: one question before anything is sent.
    const asked = (preview as RecordImportReport).asks ?? [];
    if (accept.length === 0 && asked.length > 0) throw questionOf(asked);
    const result = await client.importCommit({
      ...request(file as ImportSheet, alike, actions),
      ...(accept.length === 0 ? {} : { accept }),
    });
    if (!result.ok) {
      if (result.report !== undefined) setPreview(result.report);
      // What came up since the dry run is asked too.
      const left = result.report?.asks ?? [];
      throw left.length === 0 ? new RecordRefusal(result) : questionOf(left);
    }
    toast.success(
      words.done(
        count(result.report.createCount),
        count(result.report.updateCount),
        left(result.report)
      ),
      {
        duration: 0,
        action: {
          label: words.undo,
          onClick: () => {
            client
              .importUndo(result.batchId)
              .then((outcome) => {
                toast.success(words.undone(count(outcome.done)), {
                  description: skippedLines(outcome.skipped, words, count),
                });
                onDone("undone");
              })
              .catch((cause: unknown) => {
                toast.error(failureText(texts.remove.restoreFailed, cause));
              });
          },
        },
      }
    );
    // Nothing is left to lose: a host that keeps the wizard gets a new one.
    setBook(null);
    setFile(null);
    setPreview(null);
    setStep({ record: definition.id, index: 0 });
    onDone("imported");
  };

  return (
    <Wizard
      // Another record starts at the first step, with the file already chosen.
      key={definition.id}
      title={words.title(terms.many)}
      steps={steps}
      stepIndex={step.record === definition.id ? step.index : 0}
      onStepChange={(index) => setStep({ record: definition.id, index })}
      isDirty={file !== null}
      onFinish={finish}
      hasQuestions
      onCancel={onCancel}
      finishLabel={words.commit}
      canJump
      testId="record-import"
    />
  );
};

/**
 * Importing records from a file, as the data contract runs it: main opens the file and reads
 * the sheet, each field finds its column (similar headers already matched, `suggestMapping`), a
 * dry run counts what would be added and changed, lists every problem row and shows the rows the
 * program already has, which are left out unless the user says otherwise (8.6), and only a file
 * without problems is written, whole, in one batch that "Geri al" takes back.
 */
const ImportWizard = ({ intro, ...props }: ImportWizardProps): ReactElement => {
  const title = useRecordTexts().importing.title(props.terms.many);
  const content = (
    <>
      {intro}
      <ImportSteps {...props} />
    </>
  );
  // Inside `AppShell` the wizard names the job in the top bar: the page does not say it again.
  return useInShell() ? (
    <div className="hd-record-import-page">{content}</div>
  ) : (
    <Page title={title}>{content}</Page>
  );
};

export type { ImportWizardOutcome, ImportWizardProps };
export { importFieldsOf, ImportWizard };
