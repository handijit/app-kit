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
import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { RefOption, RefOptions } from "../client";
import type { FieldDef, TextRef } from "../definition";
import { useRecordTexts } from "../texts";
import {
  fromLocalInput,
  isPercent,
  SCALE_DIGITS,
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
  /** The choices of a `ref` field. */
  options?: RefOptions;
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
  search: RefOptions | undefined
): {
  options: RefOption[];
  isLoading: boolean;
  onSearch: (query: string) => void;
} => {
  const [found, setFound] = useState<RefOption[]>([]);
  /** Every choice main has named, so a chosen one keeps its name when the list changes. */
  const [known, setKnown] = useState<ReadonlyMap<string, RefOption>>(new Map());
  const [isLoading, setLoading] = useState(false);
  const asked = useRef(0);
  const onSearch = (query: string): void => {
    if (search === undefined) return;
    asked.current += 1;
    const call = asked.current;
    setLoading(true);
    search(record, query)
      .then((rows) => {
        if (call !== asked.current) return;
        setFound([...rows]);
        setKnown(
          (before) =>
            new Map([
              ...before,
              ...rows.map((row) => [row.value, row] as const),
            ])
        );
      })
      .catch(() => {
        if (call === asked.current) setFound([]);
      })
      .finally(() => {
        if (call === asked.current) setLoading(false);
      });
  };
  // The current value stays among the choices, so the trigger shows its name.
  const current =
    typeof value === "string" && value !== ""
      ? (known.get(value) ?? { value, label: display ?? value })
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
    props.options
  );
  // The first choices are there when the list opens.
  const first = useRef(onSearch);
  useEffect(() => {
    first.current("");
  }, []);
  return (
    <Combobox<string>
      {...control}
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
          maxRows={8}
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
          scaleDigits={SCALE_DIGITS[field.scale]}
          minFractionDigits={field.scale === "kurus" ? 2 : 0}
          min={field.min ?? 0}
          max={field.max}
          prefix={isPercent(field.scale) ? "%" : undefined}
        />
      );
    case "integer":
      return (
        <ScaledInput
          {...common}
          value={typeof value === "number" ? value : null}
          onChange={(next) => onChange(next)}
          scaleDigits={0}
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
 * and the problem under it in Turkish. A boolean is a switch with its own label.
 */
const RecordField = ({
  render,
  ...props
}: RecordFieldProps & { render?: FieldRenderer }): ReactElement => {
  const words = useRecordTexts().form;
  const { field, label, error, isReadOnly } = props;
  const hint =
    field.help === undefined
      ? field.readOnly === true
        ? words.readOnly
        : undefined
      : props.resolve(field.help);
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
      error={error}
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
