import { Combobox, DateRange, ScaledInput, Select } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import type { RefOption, RefOptions } from "../client";
import type {
  FieldDef,
  FilterDef,
  FilterValue,
  AnyRecordDefinition,
} from "../definition";
import { RefListPicker } from "../fields/ref-list-picker";
import { isPercent, SCALE_DIGITS } from "../fields/values";
import type { RecordTerms } from "../terms";
import { useRecordTexts } from "../texts";

type RecordFiltersProps = {
  definition: AnyRecordDefinition;
  terms: RecordTerms;
  values: Readonly<Record<string, FilterValue>>;
  onChange: (id: string, value: FilterValue | null) => void;
  options?: RefOptions;
};

type Range = { from: number | string | null; to: number | string | null };

const isRange = (
  value: FilterValue | undefined
): value is Extract<FilterValue, { readonly from?: unknown }> =>
  typeof value === "object" && !Array.isArray(value);

const rangeOf = (value: FilterValue | undefined): Range =>
  isRange(value)
    ? { from: null, to: null, ...value }
    : { from: null, to: null };

/** The one value a select or a picker holds of a filter that takes several. */
const firstOf = (value: FilterValue | undefined): string | null =>
  Array.isArray(value) && typeof value[0] === "string" ? value[0] : null;

/** A range with both ends open is no filter. */
const orNull = (range: Range): FilterValue | null =>
  range.from === null && range.to === null ? null : (range as FilterValue);

const RefFilter = ({
  record,
  label,
  value,
  onChange,
  options,
}: {
  record: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  options: RefOptions | undefined;
}): ReactElement => {
  const words = useRecordTexts();
  const [found, setFound] = useState<RefOption[]>([]);
  const [isLoading, setLoading] = useState(false);
  return (
    <Combobox<string>
      size="sm"
      label={label}
      options={found}
      value={value}
      onChange={onChange}
      isClearable
      isLoading={isLoading}
      onSearch={(query) => {
        if (options === undefined) return;
        setLoading(true);
        options(record, query)
          .then((rows) => setFound([...rows]))
          .catch(() => setFound([]))
          .finally(() => setLoading(false));
      }}
      labels={{
        placeholder: `${label}: ${words.list.any}`,
        searchPlaceholder: words.form.searchChoice,
        emptyMessage: words.form.noChoice,
        clearLabel: words.form.clear,
      }}
    />
  );
};

/**
 * The filters of a list, from the definition: a choice or a yes/no as a select ("Tümü" first), a
 * reference as a searchable list (over a `ref-list`, several: a record that has any of them), a number or a date as a range. Each applies at once.
 */
const RecordFilters = ({
  definition,
  terms,
  values,
  onChange,
  options,
}: RecordFiltersProps): ReactElement => {
  const words = useRecordTexts().list;
  // defineRecord has checked that each filter's kind suits its field's.
  const filterOf = (filter: FilterDef): ReactElement => {
    const field = definition.fields[filter.field] as FieldDef;
    const label = terms.label(filter.label);
    const value = values[filter.id];
    switch (filter.kind) {
      case "choice": {
        const { options: choices } = field as Extract<
          FieldDef,
          { kind: "choice" }
        >;
        return (
          <Select<string>
            size="sm"
            label={label}
            options={[
              { value: "", label: `${label}: ${words.any}` },
              ...choices.map((option) => ({
                value: option.value,
                label: terms.label(option.label),
              })),
            ]}
            value={firstOf(value) ?? ""}
            onChange={(next) =>
              onChange(filter.id, next === "" ? null : [next])
            }
          />
        );
      }
      case "boolean":
        return (
          <Select<string>
            size="sm"
            label={label}
            options={[
              { value: "", label: `${label}: ${words.any}` },
              { value: "yes", label: `${label}: ${words.yes}` },
              { value: "no", label: `${label}: ${words.no}` },
            ]}
            value={value === true ? "yes" : value === false ? "no" : ""}
            onChange={(next) =>
              onChange(filter.id, next === "" ? null : next === "yes")
            }
          />
        );
      case "ref":
        // Over a `ref-list`, a record that has any of the chosen ones: several may be chosen.
        return field.kind === "ref-list" ? (
          <RefListPicker
            record={field.record}
            value={Array.isArray(value) ? (value as string[]) : []}
            onChange={(next) =>
              onChange(filter.id, next.length === 0 ? null : next)
            }
            search={options}
            label={label}
            placeholder={`${label}: ${words.any}`}
            size="sm"
          />
        ) : (
          <RefFilter
            record={(field as Extract<FieldDef, { kind: "ref" }>).record}
            label={label}
            value={firstOf(value)}
            onChange={(next) =>
              onChange(filter.id, next === null ? null : [next])
            }
            options={options}
          />
        );
      case "range": {
        const range = rangeOf(value);
        const scale = field.kind === "number" ? field.scale : null;
        const input = (end: "from" | "to"): ReactElement => (
          <ScaledInput
            size="sm"
            aria-label={`${label}: ${end === "from" ? words.from : words.to}`}
            placeholder={end === "from" ? words.from : words.to}
            scaleDigits={scale === null ? 0 : SCALE_DIGITS[scale]}
            prefix={scale !== null && isPercent(scale) ? "%" : undefined}
            value={typeof range[end] === "number" ? range[end] : null}
            onChange={(next) =>
              onChange(filter.id, orNull({ ...range, [end]: next }))
            }
          />
        );
        return (
          <span
            className="hd-record-filters__range"
            role="group"
            aria-label={label}
          >
            {input("from")}
            {input("to")}
          </span>
        );
      }
      case "date-range": {
        const range = rangeOf(value);
        return (
          <DateRange
            size="sm"
            startLabel={`${label}: ${words.from}`}
            endLabel={`${label}: ${words.to}`}
            value={{
              start: typeof range.from === "string" ? range.from : "",
              end: typeof range.to === "string" ? range.to : "",
            }}
            onChange={(next) =>
              onChange(
                filter.id,
                orNull({
                  from: next.start === "" ? null : next.start,
                  to: next.end === "" ? null : next.end,
                })
              )
            }
          />
        );
      }
    }
  };
  return (
    <div className="hd-record-filters" role="group" aria-label={words.filters}>
      {(definition.list.filters as readonly FilterDef[]).map((filter) => (
        <span key={filter.id} className="hd-record-filters__item">
          {filterOf(filter)}
        </span>
      ))}
    </div>
  );
};

export type { RecordFiltersProps };
export { RecordFilters };
