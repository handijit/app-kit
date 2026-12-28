import {
  Combobox,
  DateField,
  Field,
  Input,
  ScaledInput,
  Select,
  Switch,
  Textarea,
} from "@handijitcom/ui";
import type { FieldChildProps } from "@handijitcom/ui";
import { useEffect, useRef } from "react";
import type { ReactElement, ReactNode } from "react";

import type { RefOption, RefOptions } from "../client";
import type { FieldDef, TextRef } from "../definition";
import { useRecordTexts } from "../texts";
import { filteredOptions } from "./ref-filters";
import type { RefFilters } from "./ref-filters";
import { RefListPicker } from "./ref-list-picker";
import { RowsEditor } from "./rows-editor";
import { useRefSearch } from "./use-ref-search";
import {
  digitsOf,
  displayValue,
  fromLocalInput,
  fromWallInput,
  groupsByComma,
  isMoney,
  isPercent,
  rowsProblems,
  unitOf,
  toLocalInput,
} from "./values";

/** What a field editor is given: its definition, value, change and the problem under it. */
type RecordFieldProps = {
  /** The field's key: its control's `name`, and its test id. */
  name: string;
  field: FieldDef;
  /** The label as shown (the term already read). */
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
  /** Why the value cannot be saved; drawn under the field and announced. */
  error?: string;
  /** A label, help line or option as shown: its term, or the text (`RecordTerms.label`). */
  resolve: (text: TextRef) => string;
  /** A `ref` field's display text for its current value ("Ankara Şubesi"). */
  display?: string;
  /** The display texts of a `ref-list`'s ids or a `rows` field's references, by id (`useRefLabels`). */
  displays?: Readonly<Record<string, string>>;
  /** The choices of a `ref` field. */
  options?: RefOptions;
  /** 8.21: which records the references offer, by field key (`{ owner: { active: true } }`). */
  refFilters?: RefFilters;
  /** 8.21: the line under the field in this form, in place of its definition's `help`. */
  hint?: string;
  /** Read-only for this form (the Trash, the read-only mode). */
  isReadOnly?: boolean;
};

/** A program's own editor of a field (a colour, a barcode with its scanner): drawn inside `Field`. */
type FieldRenderer = (
  props: RecordFieldProps & { control: FieldChildProps }
) => ReactNode;

/** The choices of a `ref` field, searched in main as the user types. */
const useRefOptions = (
  record: string,
  value: unknown,
  display: string | undefined,
  search: RefOptions | undefined,
  loading: string
): {
  options: RefOption[];
  isLoading: boolean;
  onSearch: (query: string) => void;
} => {
  const { found, known, isLoading, onSearch } = useRefSearch(record, search);
  // The current value stays among the choices, so the trigger shows its name.
  const current =
    typeof value === "string" && value !== ""
      ? // 6.0.1: an id is never shown; until its name is read the trigger says so.
        (known.get(value) ?? { value, label: display ?? loading })
      : null;
  const options =
    current === null || found.some((option) => option.value === current.value)
      ? found
      : [current, ...found];
  return { options, isLoading, onSearch };
};

const RefControl = ({
  props,
  control,
}: {
  props: RecordFieldProps & { field: Extract<FieldDef, { kind: "ref" }> };
  control: FieldChildProps;
}): ReactElement => {
  const words = useRecordTexts().form;
  const { options, isLoading, onSearch } = useRefOptions(
    props.field.record,
    props.value,
    props.display,
    filteredOptions(props.options, props.refFilters, props.name),
    words.nameLoading
  );
  // The first choices are there when the list opens.
  const first = useRef(onSearch);
  useEffect(() => {
    first.current("");
  }, []);
  return (
    <Combobox<string>
      {...control}
      label={props.label}
      options={options}
      value={typeof props.value === "string" ? props.value : null}
      onChange={(next) => props.onChange(next)}
      onSearch={props.options === undefined ? undefined : onSearch}
      isLoading={isLoading}
      isClearable={props.field.required !== true}
      isReadOnly={props.isReadOnly}
      labels={{
        placeholder: words.choose,
        searchPlaceholder: words.searchChoice,
        emptyMessage: words.noChoice,
        clearLabel: words.clear,
      }}
      testId={`field-${props.name}`}
    />
  );
};

/** The control of a field by its kind: ui's input for each, wired to `Field`'s label and error. */
const controlOf = (
  props: RecordFieldProps,
  control: FieldChildProps
): ReactNode => {
  const { field, name, value, onChange, isReadOnly = false } = props;
  const text = typeof value === "string" ? value : "";
  const common = {
    ...control,
    name,
    readOnly: isReadOnly,
    "data-testid": `field-${name}`,
  };
  switch (field.kind) {
    case "text":
      return field.multiline === true ? (
        <Textarea
          {...common}
          value={text}
          maxLength={field.maxLength}
          isAutoSize
          maxRows={16}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          {...common}
          value={text}
          maxLength={field.maxLength}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case "code":
    case "iban":
    case "vkn":
    case "tckn":
      return (
        <Input
          {...common}
          isTechnical
          value={text}
          inputMode={
            field.kind === "vkn" || field.kind === "tckn" ? "numeric" : "text"
          }
          maxLength={
            field.kind === "code"
              ? field.maxLength
              : { iban: 32, vkn: 10, tckn: 11 }[field.kind]
          }
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case "phone":
      return (
        <Input
          {...common}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case "email":
      return (
        <Input
          {...common}
          type="email"
          autoComplete="email"
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case "number":
      return (
        <ScaledInput
          {...common}
          value={typeof value === "number" ? value : null}
          onChange={(next) => onChange(next)}
          scaleDigits={digitsOf(field)}
          minFractionDigits={
            isMoney(field.scale) ? Math.min(2, digitsOf(field)) : 0
          }
          isCommaGrouping={groupsByComma(field)}
          min={field.min ?? 0}
          max={field.max}
          prefix={isPercent(field.scale) ? "%" : undefined}
          suffix={unitOf(field)}
        />
      );
    case "integer":
      return (
        <ScaledInput
          {...common}
          value={typeof value === "number" ? value : null}
          onChange={(next) => onChange(next)}
          scaleDigits={0}
          isGrouped={field.grouping !== false}
          min={field.min ?? 0}
          max={field.max}
        />
      );
    case "date":
    case "time-of-day":
      return (
        <DateField
          {...common}
          type={field.kind === "date" ? "date" : "time"}
          value={text}
          onChange={(event) =>
            onChange(event.target.value === "" ? null : event.target.value)
          }
        />
      );
    case "instant":
      return (
        <DateField
          {...common}
          type="datetime-local"
          value={toLocalInput(value)}
          onChange={(event) => onChange(fromLocalInput(event.target.value))}
        />
      );
    case "wall-time":
      // The company's clock as typed: never moved through a time zone.
      return (
        <DateField
          {...common}
          type="datetime-local"
          value={text}
          onChange={(event) => onChange(fromWallInput(event.target.value))}
        />
      );
    case "choice":
      return (
        <Select<string>
          {...control}
          label={props.label}
          options={field.options.map((option) => ({
            value: option.value,
            label: props.resolve(option.label),
          }))}
          value={text === "" ? null : text}
          onChange={(next) => onChange(next)}
          isReadOnly={isReadOnly}
          testId={`field-${name}`}
        />
      );
    case "ref-list":
      return (
        <RefListPicker
          record={field.record}
          value={Array.isArray(value) ? (value as string[]) : []}
          onChange={onChange}
          search={filteredOptions(props.options, props.refFilters, name)}
          names={props.displays}
          label={props.label}
          control={control}
          isReadOnly={isReadOnly}
          testId={`field-${name}`}
        />
      );
    case "rows":
      return (
        <RowsEditor
          name={name}
          field={field}
          label={props.label}
          value={value}
          onChange={onChange}
          resolve={props.resolve}
          control={control}
          isChecked={props.error !== undefined}
          isReadOnly={isReadOnly}
          names={props.displays}
          options={props.options}
          refFilters={props.refFilters}
          cell={controlOf}
        />
      );
  }
  // What is left is a reference to another record (a switch draws itself, `RecordField`).
  return (
    <RefControl
      props={{ ...props, field: field as Extract<FieldDef, { kind: "ref" }> }}
      control={control}
    />
  );
};

/**
 * One field of a record's form, drawn from its definition with `@handijitcom/ui`: the label (the
 * sector's term), the control its kind takes, "(zorunlu)" for a required field, the help text,
 * and the problem under it in Turkish. A boolean is a switch with its own label. A read-only
 * field (the program's, or a locked form's) reads as its text under its label.
 */
const RecordField = ({
  render,
  ...props
}: RecordFieldProps & { render?: FieldRenderer }): ReactElement => {
  const texts = useRecordTexts();
  const words = texts.form;
  const { field, label, error, isReadOnly } = props;
  // A `rows` field's refused cells carry its problem under themselves, each naming its place.
  const isInCells =
    field.kind === "rows" &&
    render === undefined &&
    error !== undefined &&
    rowsProblems(field, props.value, texts.validation, props.resolve).length >
      0;
  const hint =
    props.hint ??
    (field.help === undefined ? undefined : props.resolve(field.help));
  // A value nobody types here reads as text, not as a box that refuses typing; "–" for none.
  // A switch, a `rows` table and a `ref-list`'s names have read-only forms of their own.
  if (
    isReadOnly === true &&
    render === undefined &&
    field.kind !== "boolean" &&
    field.kind !== "rows" &&
    field.kind !== "ref-list"
  )
    return (
      <Field label={label} hint={hint} error={error}>
        {(control) => (
          <output
            id={control.id}
            aria-describedby={control["aria-describedby"]}
            className="hd-record-form__value"
            data-testid={`field-${props.name}`}
          >
            {displayValue(
              field,
              props.value,
              texts.values,
              props.resolve,
              props.display
            )}
          </output>
        )}
      </Field>
    );
  if (field.kind === "boolean" && render === undefined)
    return (
      <Switch
        name={props.name}
        label={label}
        hint={hint}
        error={error}
        checked={props.value === true}
        disabled={isReadOnly === true}
        onChange={(event) => props.onChange(event.target.checked)}
        data-testid={`field-${props.name}`}
      />
    );
  return (
    <Field
      label={label}
      hint={hint}
      error={isInCells ? undefined : error}
      isRequired={field.required === true}
      requiredLabel={words.required}
    >
      {(control) =>
        render === undefined
          ? controlOf(props, control)
          : render({ ...props, control })
      }
    </Field>
  );
};

export type { FieldRenderer, RecordFieldProps };
export { RecordField };
