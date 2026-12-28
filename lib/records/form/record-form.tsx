import { failureText } from "@handijitcom/app-kit";
import {
  Comparison,
  useAcceptQuestion,
  useShortcuts,
  useUnreadableCheck,
  useUnsavedWork,
  WriteButton,
} from "@handijitcom/app-kit/react";
import { Alert, Button, Text, toast, UISize, UIVariant } from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { flushSync } from "react-dom";

import { isRefusal, rowOf } from "../client";
import type { RecordRow, RefOptions } from "../client";
import type { RefFilters } from "../fields/ref-filters";
import type {
  FieldDef,
  RecordClient,
  AnyRecordDefinition,
} from "../definition";
import { DraftNotice } from "../drafts/draft-notice";
import type { DraftStore } from "../drafts/draft-store";
import { useDraft } from "../drafts/use-draft";
import { isFinal } from "../final";
import { RecordField } from "../fields/record-field";
import type { FieldRenderer } from "../fields/record-field";
import {
  displayValue,
  inRecordCurrency,
  withValue,
  fieldProblem,
  initialValues,
  isAsked,
  sameValues,
  valuesOf,
  valuesToSave,
} from "../fields/values";
import type { FormValues } from "../fields/values";
import type { RefDisplay, RefLabels } from "../list/use-ref-labels";
import { checkValues } from "./check-values";
import { useFormRefNames } from "./use-form-ref-names";
import type { RecordTerms } from "../terms";
import { useRecordTexts } from "../texts";
import { titleOf } from "../title";

/** How a save ended: the row main wrote, whether it was new, and whether a new form follows. */
type SavedRecord = { row: RecordRow; isNew: boolean; andNew: boolean };

type RecordFormProps = {
  definition: AnyRecordDefinition;
  terms: RecordTerms;
  client: Pick<RecordClient, "save" | "get" | "restore">;
  /** The choices of the form's `ref` fields. */
  options?: RefOptions;
  /** 8.21: which records the references offer, by field key (`{ owner: { active: true } }`). */
  refFilters?: RefFilters;
  /** The record to edit; null writes a new one. */
  row: RecordRow | null;
  onSaved: (saved: SavedRecord) => void;
  /** A deleted record was brought back from the Trash. */
  onRestored?: (row: RecordRow) => void;
  /** The program's own editors of some fields. */
  renderField?: Readonly<Record<string, FieldRenderer>>;
  /** Nothing can be written (the read-only mode of a license not in force). */
  isReadOnly?: boolean;
  /** The user's write permission (`permissions.write`); without it the form is read-only. */
  canWrite?: boolean;
  /** The user's remove permission (`permissions.remove`): "Geri getir" of a deleted record. */
  canRestore?: boolean;
  /** Where drafts are kept; default the window's store. */
  draftStore?: DraftStore;
  /** A `ref` field's display text in a row (`useRefLabels`); default main's `<field>__display`. */
  refDisplay?: RefDisplay;
  /**
   * 6.0.1: reads the names of references the form starts with (a new record's preset ones) that
   * `refDisplay` does not know; the same function `RecordScreen` takes.
   */
  refLabels?: RefLabels;
};

const ownDisplay: RefDisplay = (key, row) => {
  const given = row[`${key}__display`];
  return typeof given === "string" ? given : undefined;
};

/** Field key → the sentence under it. */
type Problems = Record<string, string>;

/**
 * A record's form, from its definition: every field with the control its kind takes, the
 * problems under the fields in Turkish (checked in the form, then by main: a duplicate code comes
 * back on its field), ⌘S saves, ⌘⇧S saves and opens a new one, a half-filled form is kept as a
 * draft and offered back, and a record changed meanwhile opens the comparison of the two versions.
 * A deleted record is shown read-only with "Geri getir"; a final document read-only with why.
 */
const RecordForm = ({
  definition,
  terms,
  client,
  options,
  refFilters,
  row,
  onSaved,
  onRestored,
  renderField = {},
  isReadOnly = false,
  canWrite = true,
  canRestore = true,
  draftStore,
  refDisplay = ownDisplay,
  refLabels,
}: RecordFormProps): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.form;
  const isDeleted = row !== null && (row.deleted_at ?? null) !== null;
  const isFinalDocument = row !== null && isFinal(definition, row);
  const locked = isReadOnly || isDeleted || isFinalDocument || !canWrite;
  const opened =
    row === null ? initialValues(definition) : valuesOf(definition, row);
  const [base, setBase] = useState({
    id: row?.id ?? null,
    version: row?.version ?? 0,
    values: opened,
  });
  const [values, setValues] = useState<FormValues>(opened);
  const refNames = useFormRefNames(
    definition,
    row,
    values,
    refDisplay,
    refLabels
  );
  const [problems, setProblems] = useState<Problems>({});
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<RecordRow | null>(null);
  const rootRef = useRef<HTMLFormElement>(null);
  const unreadableIn = useUnreadableCheck();
  const write = useAcceptQuestion();
  const isDirty = !locked && !sameValues(values, base.values);

  // A newer version of the same record (saved here or elsewhere) replaces an untouched form.
  if (
    row !== null &&
    row.id === base.id &&
    row.version > base.version &&
    !isDirty
  ) {
    setBase({ id: row.id, version: row.version, values: opened });
    setValues(opened);
  }

  const draft = useDraft<FormValues>({
    key: locked ? null : `${definition.id}:${row?.id ?? "new"}`,
    value: values,
    isDirty,
    store: draftStore,
  });

  // A new record's form starts in its first field: the quickest entry is typing at once.
  useEffect(() => {
    if (row !== null) return;
    rootRef.current
      ?.querySelector<HTMLElement>(
        "input:not([type='checkbox']), textarea, button[aria-haspopup]"
      )
      ?.focus();
  }, [row]);

  const fieldOf = (key: string, on: FormValues = values): FieldDef =>
    inRecordCurrency(definition, key, on);
  const labelOf = (key: string): string => terms.label(fieldOf(key).label);

  const check = (next: FormValues): { fields: Problems; form: string[] } => {
    const { fields, issues } = checkValues({
      definition,
      terms,
      texts: texts.validation,
      values: next,
      row,
    });
    const form: string[] = [];
    for (const issue of issues)
      if (issue.field in definition.fields)
        fields[issue.field] ??= issue.message;
      else form.push(issue.message);
    return { fields, form };
  };

  const focusFirstProblem = (): void => {
    // After React has drawn the problems.
    setTimeout(() => {
      rootRef.current
        ?.querySelector<HTMLElement>("[aria-invalid='true']")
        ?.focus();
    }, 0);
  };

  const change = (key: string, value: unknown): void => {
    const next = withValue(definition, values, key, value);
    setValues(next);
    // A problem goes as soon as the field is right; a new one waits for the save.
    if (problems[key] !== undefined) {
      const problem = fieldProblem(
        fieldOf(key, next),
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
    }
  };

  const save = (
    andNew: boolean,
    version = base.version,
    saving = values
  ): Promise<boolean> => {
    if (locked || isSaving) return Promise.resolve(false);
    const unreadable = unreadableIn(rootRef.current);
    if (unreadable !== null) {
      setFormProblem(unreadable);
      return Promise.resolve(false);
    }
    const found = check(saving);
    if (Object.keys(found.fields).length > 0 || found.form.length > 0) {
      setProblems(found.fields);
      setFormProblem(
        found.form.length > 0
          ? found.form.join(" ")
          : words.invalid(Object.keys(found.fields).length)
      );
      focusFirstProblem();
      return Promise.resolve(false);
    }
    setSaving(true);
    setProblems({});
    setFormProblem(null);
    const isNew = row === null;
    return write((yes) =>
      client
        .save({
          ...valuesToSave(definition, saving),
          ...(isNew ? {} : { id: row.id, version }),
          ...yes,
        })
        .then(rowOf)
    )
      .then((saved) => {
        if (saved === null) return false;
        draft.clear();
        const title = titleOf(definition, saved, refNames.display);
        // Drawn before the notice: whoever goes on as soon as it shows is not asked about saved work.
        flushSync(() => {
          setBase({
            id: saved.id,
            version: saved.version,
            values: valuesOf(definition, saved),
          });
          setValues(valuesOf(definition, saved));
          setSaving(false);
        });
        toast.success(isNew ? words.created(title) : words.saved(title));
        onSaved({ row: saved, isNew, andNew });
        return true;
      })
      .catch((cause: unknown) => {
        if (!isNew && isRefusal(cause, "VERSION_CONFLICT")) {
          return client
            .get(row.id)
            .then(rowOf)
            .then((theirs) => {
              setConflict(theirs);
              return false;
            });
        }
        const fields: Problems = {};
        if (isRefusal(cause))
          for (const issue of cause.fields)
            if (issue.field in definition.fields)
              fields[issue.field] = issue.message;
        setProblems(fields);
        setFormProblem(failureText(words.saveFailed, cause));
        if (Object.keys(fields).length > 0) focusFirstProblem();
        return false;
      })
      .catch((cause: unknown) => {
        setFormProblem(failureText(words.saveFailed, cause));
        return false;
      })
      .finally(() => {
        setSaving(false);
      });
  };

  useUnsavedWork(isDirty, () => save(false));

  const restore = (deleted: RecordRow): Promise<void> =>
    client
      .restore({ id: deleted.id, version: deleted.version })
      .then(rowOf)
      .then((back) => {
        toast.success(
          texts.remove.restored(titleOf(definition, back, refNames.display))
        );
        onRestored?.(back);
      })
      .catch((cause: unknown) => {
        toast.error(failureText(texts.remove.restoreFailed, cause));
      });

  // ⌘⇧S first: a shortcut of a letter matches with Shift held too.
  const onKeyDown = useShortcuts([
    { shortcut: "Mod+Shift+S", run: () => void save(true), isEnabled: !locked },
    { shortcut: "Mod+S", run: () => void save(false), isEnabled: !locked },
    { shortcut: "Mod+Enter", run: () => void save(false), isEnabled: !locked },
  ]);

  if (conflict !== null && row !== null) {
    const keys = Object.keys(definition.fields).filter(
      (key) => definition.fields[key]?.readOnly !== true
    );
    // My side's references read their names from the record as it was opened.
    const displayOf = (
      source: Readonly<Record<string, unknown>>,
      key: string
    ): unknown =>
      refDisplay(key, source) ??
      (source[key] === row[key] ? refDisplay(key, row) : undefined);
    const side = (
      id: string,
      title: string,
      source: Readonly<Record<string, unknown>>
    ) => ({
      id,
      title,
      values: Object.fromEntries(
        keys.map((key) => [
          key,
          displayValue(
            fieldOf(key, source),
            source[key],
            texts.values,
            terms.label,
            displayOf(source, key) ?? refNames.displays(key)
          ),
        ])
      ),
      raw: Object.fromEntries(keys.map((key) => [key, source[key] ?? null])),
    });
    return (
      <div className="hd-record-form">
        <Alert tone="warning" title={words.conflictTitle}>
          {words.conflictDescription}
        </Alert>
        <Comparison
          label={words.conflictCompare}
          fields={keys.map((key) => ({ key, label: labelOf(key) }))}
          sides={[
            side("mine", words.conflictMine, values),
            side("theirs", words.conflictTheirs, conflict),
          ]}
          onResolve={(choices) => {
            const merged: FormValues = { ...valuesOf(definition, conflict) };
            for (const key of keys)
              if (choices[key] !== "theirs") merged[key] = values[key] ?? null;
            const theirs = conflict;
            setConflict(null);
            setBase({
              id: theirs.id,
              version: theirs.version,
              values: valuesOf(definition, theirs),
            });
            setValues(merged);
            void save(false, theirs.version, merged);
          }}
        />
        <div className="hd-record-form__footer">
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={() => {
              const theirs = conflict;
              setConflict(null);
              draft.clear();
              setBase({
                id: theirs.id,
                version: theirs.version,
                values: valuesOf(definition, theirs),
              });
              setValues(valuesOf(definition, theirs));
            }}
          >
            {words.conflictLoadTheirs}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <form
        ref={rootRef}
        className="hd-record-form"
        noValidate
        aria-busy={isSaving || undefined}
        onKeyDown={onKeyDown}
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        {isFinalDocument && <Alert tone="info">{words.finalNotice}</Alert>}
        {isDeleted && (
          <Alert
            tone="warning"
            action={
              canRestore && (
                <WriteButton
                  type="button"
                  variant={UIVariant.PRIMARY}
                  size={UISize.SMALL}
                  disabled={isReadOnly}
                  onClick={() => restore(row)}
                >
                  {words.restore}
                </WriteButton>
              )
            }
          >
            {words.deletedNotice}
          </Alert>
        )}
        <DraftNotice
          draft={draft.draft}
          onRestore={() => {
            // The notice is shown only with a draft, so there is one to take.
            setValues({ ...values, ...(draft.restore() as FormValues) });
          }}
          onDiscard={draft.discard}
        />
        {formProblem !== null && <Alert tone="danger">{formProblem}</Alert>}
        {!locked &&
          Object.entries(definition.fields).some(
            ([key, field]) =>
              field.readOnly === true &&
              field.help === undefined &&
              renderField[key] === undefined &&
              field.kind !== "boolean" &&
              field.kind !== "rows" &&
              field.kind !== "ref-list"
          ) && (
            <Text
              as="p"
              variant="small"
              tone="secondary"
              className="hd-record-form__note"
            >
              {words.readOnly}
            </Text>
          )}
        <div className="hd-record-form__fields">
          {Object.entries(definition.fields)
            .filter(([, field]) => isAsked(field, values))
            .map(([key, field]) => (
              <div
                key={key}
                className={
                  (field.kind === "text" && field.multiline === true) ||
                  field.kind === "rows"
                    ? "hd-record-form__field hd-record-form__field--wide"
                    : "hd-record-form__field"
                }
              >
                <RecordField
                  name={key}
                  field={fieldOf(key)}
                  label={labelOf(key)}
                  value={values[key]}
                  onChange={(value) => change(key, value)}
                  error={problems[key]}
                  display={refNames.display(key)}
                  displays={refNames.displays(key)}
                  resolve={terms.label}
                  options={options}
                  refFilters={refFilters}
                  isReadOnly={locked || field.readOnly === true}
                  render={renderField[key]}
                />
              </div>
            ))}
        </div>
        {!locked && (
          <div className="hd-record-form__footer">
            <Button
              type="button"
              variant={UIVariant.GHOST}
              size={UISize.SMALL}
              disabled={!isDirty || isSaving}
              onClick={() => {
                draft.clear();
                setValues(base.values);
                setProblems({});
                setFormProblem(null);
              }}
            >
              {words.cancel}
            </Button>
            <span className="hd-record-form__spacer" />
            <WriteButton
              type="button"
              variant={UIVariant.SECONDARY}
              size={UISize.SMALL}
              disabled={isSaving}
              onClick={() => void save(true)}
            >
              {words.saveAndNew}
            </WriteButton>
            <WriteButton
              type="submit"
              variant={UIVariant.PRIMARY}
              size={UISize.SMALL}
              disabled={isSaving}
            >
              {words.save}
            </WriteButton>
          </div>
        )}
      </form>
    </>
  );
};

export type { RecordFormProps, SavedRecord };
export { RecordForm };
