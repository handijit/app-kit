import { failureText, isDevelopment } from "@handijitcom/app-kit";
import { useAcceptQuestion, WriteFormDialog } from "@handijitcom/app-kit/react";
import { Disclosure, FormGrid, FormGridItem, toast } from "@handijitcom/ui";
import type { FormGridSpan } from "@handijitcom/ui";
import { useEffect, useMemo, useState } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { isRefusal, rowOf } from "../client";
import type { RecordRow, RefOptions } from "../client";
import type { RefFilters } from "../fields/ref-filters";
import type {
  AnyRecordDefinition,
  FieldDef,
  RecordClient,
} from "../definition";
import { RecordField } from "../fields/record-field";
import type { FieldRenderer } from "../fields/record-field";
import {
  fieldProblem,
  inRecordCurrency,
  initialValues,
  isAsked,
  sameValues,
  valuesOf,
  valuesToSave,
  withValue,
} from "../fields/values";
import type { FormValues } from "../fields/values";
import type { RefDisplay, RefLabels } from "../list/use-ref-labels";
import { checkValues } from "./check-values";
import { useFormRefNames } from "./use-form-ref-names";
import type { RecordTerms } from "../terms";
import { useRecordTexts } from "../texts";
import { titleOf } from "../title";

/** The span a field takes in the form grid by its kind (TASARIM §5); a program may override it. */
const spanOf = (field: FieldDef): FormGridSpan => {
  switch (field.kind) {
    case "rows":
    case "ref-list":
      return 12;
    case "text":
      return field.multiline === true ? 12 : 6;
    case "number":
    case "integer":
    case "date":
    case "instant":
    case "time-of-day":
    case "wall-time":
    case "phone":
    case "code":
    case "vkn":
    case "tckn":
      return 4;
    default:
      return 6;
  }
};

type RecordFormDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  definition: AnyRecordDefinition;
  terms: RecordTerms;
  client: Pick<RecordClient, "save">;
  /** The record to change; null writes a new one. */
  row: RecordRow | null;
  /**
   * The fields the dialog asks, in order (TASARIM §4: up to seven; more is a page or a wizard).
   * Default: every field the user writes (not `readOnly`; a `rows` one only when it is
   * required, 8.6).
   */
  fields?: readonly string[];
  /**
   * 8.7: the optional `rows` fields the dialog leaves out on purpose, written on a screen of their
   * own. One left out without `fields` or this is told on the console of a development build.
   */
  omitted?: readonly string[];
  /**
   * A new record's starting values (a date of today, the record it belongs to). One that comes after
   * the dialog opened (it was still being read) fills a field nobody has touched.
   */
  initial?: Readonly<Record<string, unknown>>;
  /** The dialog's title: what it makes or changes ("Parça ya da işçilik ekle"). */
  title: string;
  /** One line under the title (the record it belongs to). */
  description?: ReactNode;
  /** A line at the footer's start (2.0, the canvas): what the form adds up to. */
  footerNote?: ReactNode;
  /** The primary button ("Ekle", "Kaydet"). */
  submitLabel: string;
  /**
   * The dialog's width. Default from its fields (480px up to four, 640px above or, 8.6, with a
   * `rows` table among them); pass it only with a
   * reason written beside it (TASARIM §4): a program's own editor that needs the room.
   */
  size?: ComponentProps<typeof WriteFormDialog>["size"];
  /**
   * 8.21: the fields of `fields` seldom asked (a card's VAT rate): in a closed "Diğer bilgiler"
   * under the others, which opens by itself when one of them has a problem.
   */
  more?: readonly string[];
  /** 8.21: a field's line in this form, in place of its definition's `help`. */
  hints?: Readonly<Record<string, string>>;
  /** The grid span of some fields, instead of the one their kind takes. */
  spans?: Readonly<Record<string, FormGridSpan>>;
  /** The choices of `ref` fields. */
  options?: RefOptions;
  /** 8.21: which records the references offer, by field key (`{ owner: { active: true } }`). */
  refFilters?: RefFilters;
  /** The program's own editors of some fields. */
  renderField?: Readonly<Record<string, FieldRenderer>>;
  /** A `ref` field's display text in the row; default main's `<field>__display`. */
  refDisplay?: RefDisplay;
  /**
   * 6.0.1: reads the names of references the dialog starts with (`initial`'s preset ones) that
   * `refDisplay` does not know; the same function `RecordScreen` takes.
   */
  refLabels?: RefLabels;
  /** The row main wrote; the dialog has closed itself. */
  onSaved: (row: RecordRow, isNew: boolean) => void;
  testId?: string;
};

/** The lists left out without a word, each said once. */
const told = new Set<string>();

/** The most fields of the 480px dialog (TASARIM §4). */
const COMPACT_FIELDS = 4;

const ownDisplay: RefDisplay = (key, row) => {
  const given = row[`${key}__display`];
  return typeof given === "string" ? given : undefined;
};

/**
 * A record's form in a dialog, from its definition (1.10, TASARIM §4): the chosen fields in a
 * `FormGrid` with the control each kind takes, ui's `FormDialog` choosing 480 or 640px from them,
 * the problems under their fields (checked here, then main's refusal mapped back to its fields),
 * a question before unsaved changes are dropped. The fields left out keep their values. While the
 * program is read-only the primary is greyed and says why (7.3).
 */
const RecordFormDialog = ({
  isOpen,
  onClose,
  definition,
  terms,
  client,
  row,
  fields,
  omitted,
  initial,
  title,
  description,
  footerNote,
  submitLabel,
  size,
  more = [],
  hints = {},
  spans = {},
  options,
  refFilters,
  renderField = {},
  refDisplay = ownDisplay,
  refLabels,
  onSaved,
  testId,
}: RecordFormDialogProps): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.form;
  const keys =
    fields ??
    Object.entries(definition.fields)
      .filter(
        ([, field]) =>
          field.readOnly !== true &&
          (field.kind !== "rows" || field.required === true)
      )
      .map(([key]) => key);
  const forgotten =
    fields === undefined
      ? Object.entries(definition.fields)
          .filter(
            ([key, field]) =>
              field.kind === "rows" &&
              field.readOnly !== true &&
              field.required !== true &&
              omitted?.includes(key) !== true
          )
          .map(([key]) => `${definition.id}.${key}`)
          .join(", ")
      : "";
  useEffect(() => {
    if (forgotten === "" || told.has(forgotten) || !isDevelopment()) return;
    told.add(forgotten);
    // eslint-disable-next-line no-console -- told to the engine's author; the person's form goes on
    console.error(
      `app-kit: the record dialog does not ask ${forgotten}; name it in \`fields\`, or in \`omitted\` when another screen writes it.`
    );
  }, [forgotten]);
  const opened: FormValues =
    row === null
      ? { ...initialValues(definition), ...initial }
      : valuesOf(definition, row);
  // What the form starts from, as last given: the same values keep their identity.
  const [base, setBase] = useState<FormValues>(opened);
  if (!sameValues(base, opened)) setBase(opened);
  // Only what the person changed is kept over it: the rest follows, and is no change of theirs.
  const [typed, setTyped] = useState<FormValues>({});
  const values = useMemo<FormValues>(
    () => ({ ...base, ...typed }),
    [base, typed]
  );
  const refNames = useFormRefNames(
    definition,
    row,
    values,
    refDisplay,
    refLabels
  );
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const write = useAcceptQuestion();
  const [isMoreOpen, setMoreOpen] = useState(false);

  const clear = (): void => {
    setMoreOpen(false);
    setTyped({});
    setProblems({});
    setFormProblem(null);
  };
  // Closed by its screen, or on another record: nothing of the one before stays.
  const subject = isOpen ? `open:${row?.id ?? ""}` : "closed";
  const [shownSubject, setShownSubject] = useState(subject);
  if (shownSubject !== subject) {
    setShownSubject(subject);
    clear();
  }

  const fieldOf = (key: string, on: FormValues = values): FieldDef =>
    inRecordCurrency(definition, key, on);
  const shown = keys.filter((key) => isAsked(fieldOf(key), values));
  // The width is of every field the dialog may ask: it does not change under the person's hands.
  const width =
    size ??
    (keys.some((key) => fieldOf(key).kind === "rows")
      ? "document"
      : keys.some((key) => fieldOf(key).visibleWhen !== undefined)
        ? keys.length > COMPACT_FIELDS
          ? "standard"
          : "compact"
        : undefined);
  const labelOf = (key: string): string => terms.label(fieldOf(key).label);

  /** The problems under their fields; one in the closed part opens it. */
  const showProblems = (found: Record<string, string>): void => {
    setProblems(found);
    if (more.some((key) => found[key] !== undefined)) setMoreOpen(true);
  };

  const close = (): void => {
    clear();
    onClose();
  };

  const change = (key: string, value: unknown): void => {
    setTyped((before) => {
      const from = { ...base, ...before };
      const after = withValue(definition, from, key, value);
      return {
        ...before,
        // A new currency writes the amounts anew too.
        ...Object.fromEntries(
          Object.entries(after).filter(
            ([name, next]) => name === key || next !== from[name]
          )
        ),
      };
    });
    if (problems[key] === undefined) return;
    const problem = fieldProblem(
      fieldOf(key, { ...values, [key]: value }),
      labelOf(key),
      value,
      texts.validation,
      terms.label
    );
    setProblems((before) => {
      const after = { ...before };
      if (problem === null) delete after[key];
      else after[key] = problem;
      return after;
    });
  };

  /** Main's or the rules' issues: a shown field's under it, any other in the form's sentence. */
  const place = (
    issues: readonly { field: string; message: string }[]
  ): { fields: Record<string, string>; rest: string[] } => {
    const found: Record<string, string> = {};
    const rest: string[] = [];
    for (const issue of issues)
      if (shown.includes(issue.field)) found[issue.field] ??= issue.message;
      else rest.push(issue.message);
    return { fields: found, rest };
  };

  /** The save as a promise, so ui's `FormDialog` moves the focus to a field main refused too. */
  const submit = (): void | Promise<void> => {
    const { fields: checked, issues } = checkValues({
      definition,
      terms,
      texts: texts.validation,
      values,
      row,
      keys: shown,
    });
    const placed = place(issues);
    Object.assign(checked, placed.fields);
    const { rest } = placed;
    if (Object.keys(checked).length > 0 || rest.length > 0) {
      showProblems(checked);
      setFormProblem(rest.length > 0 ? rest.join(" ") : null);
      return;
    }
    const isNew = row === null;
    setSaving(true);
    setProblems({});
    setFormProblem(null);
    return write((yes) =>
      client
        .save({
          ...valuesToSave(definition, values),
          ...(isNew ? {} : { id: row.id, version: row.version }),
          ...yes,
        })
        .then(rowOf)
    )
      .then((saved) => {
        setSaving(false);
        if (saved === null) return;
        const name = titleOf(definition, saved, refNames.display);
        toast.success(isNew ? words.created(name) : words.saved(name));
        onSaved(saved, isNew);
        onClose();
      })
      .catch((cause: unknown) => {
        setSaving(false);
        const placed = isRefusal(cause)
          ? place(cause.fields)
          : { fields: {}, rest: [] };
        showProblems(placed.fields);
        setFormProblem(failureText(words.saveFailed, cause));
      });
  };

  const closed = shown.filter((key) => more.includes(key));
  const drawn = (key: string): ReactElement => {
    const field = fieldOf(key);
    return (
      <FormGridItem key={key} span={spans[key] ?? spanOf(field)}>
        <RecordField
          name={key}
          field={field}
          label={labelOf(key)}
          value={values[key]}
          onChange={(value) => change(key, value)}
          error={problems[key]}
          display={refNames.display(key)}
          displays={refNames.displays(key)}
          resolve={terms.label}
          options={options}
          refFilters={refFilters}
          hint={hints[key]}
          isReadOnly={field.readOnly === true}
          render={renderField[key]}
        />
      </FormGridItem>
    );
  };
  return (
    <>
      <WriteFormDialog
        isOpen={isOpen}
        onClose={close}
        title={title}
        description={description}
        footerNote={footerNote}
        submitLabel={submitLabel}
        onSubmit={submit}
        isSubmitting={isSaving}
        isDirty={!sameValues(values, base)}
        error={formProblem ?? undefined}
        size={width}
        testId={testId}
      >
        <FormGrid>
          {shown.filter((key) => !more.includes(key)).map(drawn)}
          {closed.length > 0 && (
            <FormGridItem span={12}>
              <div className="hd-new-record__more">
                <Disclosure
                  variant="plain"
                  summary={words.more}
                  isOpen={isMoreOpen}
                  onOpenChange={setMoreOpen}
                >
                  <FormGrid>{closed.map(drawn)}</FormGrid>
                </Disclosure>
              </div>
            </FormGridItem>
          )}
        </FormGrid>
      </WriteFormDialog>
    </>
  );
};

export type { RecordFormDialogProps };
export { RecordFormDialog, spanOf };
