import { Combobox } from "@handijitcom/ui";
import type { FieldChildProps } from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactElement, Ref } from "react";

import { useAppKit } from "../provider/app-kit-provider";

/** A registered record a typed text may be. */
type SuggestOption = {
  value: string;
  label: string;
  /** The two or three things that tell it from its like: "0532 111 22 33 · 34 ABC 123". */
  description?: string;
};

type SuggestFieldProps<Option extends SuggestOption = SuggestOption> =
  Partial<FieldChildProps> & {
    /** The label of the field around it: the name of the box, of its list and of its clear button. */
    label: string;
    /** The text as typed. */
    value: string;
    /** The user typed: the record picked before is not what the field says any more. */
    onChange: (text: string, event: ChangeEvent<HTMLInputElement>) => void;
    /** The registered records a text finds (by name, phone, plate), best first; for "" the latest. */
    search: (text: string) => Promise<readonly Option[]>;
    /** One of them was picked: the form takes its details, this field's text included. */
    onPick: (option: Option) => void;
    /** The row of a text nothing is found for: `Yeni müşteri: ${text}`. Left out, there is none. */
    newLabel?: (text: string) => string;
    /** Takes the pick back; given while a record is picked, it draws the button for it. */
    onClear?: (() => void) | undefined;
    /** "tel" for a phone; default a plain text. */
    type?: "text" | "tel";
    placeholder?: string;
    /** Opens with the focus. */
    autoFocus?: boolean;
    isReadOnly?: boolean;
    ref?: Ref<HTMLInputElement>;
    testId?: string;
  };

/**
 * One field both typed in and picked from (8.32), ui's `Combobox` whose value is the text itself: the
 * registered records open under it while it is typed; pressed, its text is selected and its list
 * opens, the latest ones when it is empty. One picked fills the form (`fillFields`); none picked, the
 * text is a new record's.
 */
const SuggestField = <Option extends SuggestOption = SuggestOption>({
  label,
  value,
  onChange,
  search,
  onPick,
  newLabel,
  onClear,
  placeholder = "",
  isReadOnly = false,
  ...control
}: SuggestFieldProps<Option>): ReactElement => {
  const words = useAppKit().labels.templates.suggest;
  /** The answer to the last search; null until one came. */
  const [found, setFound] = useState<readonly Option[] | null>(null);
  const [isLoading, setLoading] = useState(false);
  /** The last search asked for: an older one's answer is dropped. */
  const asked = useRef(0);
  useEffect(
    () => () => {
      asked.current += 1;
    },
    []
  );
  const ask = (text: string): void => {
    asked.current += 1;
    const call = asked.current;
    const answer = (options: readonly Option[] | null): void => {
      if (call !== asked.current) return;
      setFound(options);
      setLoading(false);
    };
    setLoading(true);
    // A search that fails offers nothing: the text can still be typed.
    search(text.trim()).then(answer, () => answer(null));
  };
  // The row of a new one stands where nothing was found; pressed, the text stays as typed.
  const isNew = newLabel !== undefined && found?.length === 0;
  return (
    <Combobox
      {...control}
      label={label}
      labels={{
        placeholder,
        clearLabel: words.clear(label),
        ...(newLabel === undefined ? {} : { create: newLabel }),
      }}
      options={[...(found ?? [])]}
      value={null}
      text={value}
      onTextChange={onChange}
      onChange={(picked) => {
        if (picked === null) onClear?.();
        const option = found?.find((each) => each.value === picked);
        if (option !== undefined) onPick(option);
      }}
      onSearch={ask}
      isLoading={isLoading}
      {...(isNew ? { onCreate: () => undefined } : {})}
      isClearable={onClear !== undefined}
      isReadOnly={isReadOnly}
    />
  );
};

export type { SuggestFieldProps, SuggestOption };
export { SuggestField };
