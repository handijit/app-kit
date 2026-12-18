import { Combobox, IconButton } from "@handijitcom/ui";
import type { FieldChildProps } from "@handijitcom/ui";
import { useEffect, useRef } from "react";
import type { ReactElement } from "react";
import { XLg } from "react-bootstrap-icons";

import type { RefOptions } from "../client";
import { useRecordTexts } from "../texts";
import { useRefSearch } from "./use-ref-search";

/** What the picker of several references is given. */
type RefListPickerProps = {
  /** The referenced record, by its definition's `id`. */
  record: string;
  /** The chosen ids, in the order chosen. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  /** Main's search of the referenced record's choices. */
  search: RefOptions | undefined;
  /** The names of chosen ids known beforehand (`useRefLabels`); else "Yükleniyor…" until the search names them. */
  names?: Readonly<Record<string, string>>;
  /** The group's accessible name: the field's label. */
  label: string;
  /** The text of the picker that adds a choice; default "Seçin" (`form.choose`). */
  placeholder?: string;
  /** `Field`'s id and aria links, given to the picker. */
  control?: FieldChildProps;
  size?: "sm" | "md";
  isReadOnly?: boolean;
  testId?: string;
};

/**
 * Several references at once (an engine-kit `ref-list` field, a filter that takes any of them):
 * each chosen record a chip with a button that removes it, and a searchable picker that adds one more. A
 * read-only picker shows the names alone.
 */
const RefListPicker = ({
  record,
  value,
  onChange,
  search,
  names = {},
  label,
  placeholder,
  control,
  size,
  isReadOnly = false,
  testId,
}: RefListPickerProps): ReactElement => {
  const words = useRecordTexts();
  const { found, known, isLoading, onSearch } = useRefSearch(record, search);
  // The first choices are there when the list opens.
  const first = useRef(onSearch);
  useEffect(() => {
    if (!isReadOnly) first.current("");
  }, [isReadOnly]);

  // 6.0.1: an id is never shown; until its name is read the chip says so.
  const nameOf = (id: string): string =>
    known.get(id)?.label ?? names[id] ?? words.form.nameLoading;
  return (
    <div
      className="hd-record-ref-list"
      role="group"
      aria-label={label}
      data-testid={testId}
    >
      {isReadOnly && value.length === 0 && words.values.empty}
      {value.length > 0 && (
        <ul className="hd-record-ref-list__chips">
          {value.map((id) => (
            <li key={id} className="hd-record-ref-list__chip">
              {nameOf(id)}
              {!isReadOnly && (
                <IconButton
                  type="button"
                  size="sm"
                  icon={<XLg aria-hidden="true" />}
                  label={words.form.removeChoice(nameOf(id))}
                  onClick={() => onChange(value.filter((item) => item !== id))}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {!isReadOnly && (
        <Combobox<string>
          {...control}
          label={label}
          size={size}
          options={found.filter((option) => !value.includes(option.value))}
          value={null}
          // Never cleared (it holds no value): each choice is one more.
          onChange={(next) => onChange([...value, next as string])}
          onSearch={search === undefined ? undefined : onSearch}
          isLoading={isLoading}
          labels={{
            placeholder: placeholder ?? words.form.choose,
            searchPlaceholder: words.form.searchChoice,
            emptyMessage: words.form.noChoice,
          }}
          testId={testId === undefined ? undefined : `${testId}-add`}
        />
      )}
    </div>
  );
};

export type { RefListPickerProps };
export { RefListPicker };
