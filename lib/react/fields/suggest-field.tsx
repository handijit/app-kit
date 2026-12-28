import { IconButton, Input } from "@handijitcom/ui";
import type { FieldChildProps } from "@handijitcom/ui";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type {
  ChangeEvent,
  KeyboardEvent,
  ReactElement,
  ReactNode,
  Ref,
} from "react";
import { XLg } from "react-bootstrap-icons";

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
    /** The field's label: the name of the list of records found. */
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

/** A pause in typing (ms) before the records are searched. */
const PAUSE = 250;

/** Letters alike to a search: "İ", "I", "ı" and "i" are one, "Ş" is "s"; each stays one letter. */
const plain = (text: string): string =>
  [...text]
    .map((letter) =>
      (letter.toLocaleLowerCase("tr").normalize("NFD")[0] as string).replace(
        "ı",
        "i"
      )
    )
    .join("");

/** A row's text, the first place of each typed word marked. */
const marked = (text: string, typed: string): ReactNode => {
  const letters = [...text];
  const whole = plain(text);
  const isFound = letters.map(() => false);
  for (const word of plain(typed)
    .split(/\s+/)
    .filter((part) => part !== "")) {
    const from = whole.indexOf(word);
    if (from !== -1) isFound.fill(true, from, from + word.length);
  }
  const parts: { text: string; isFound: boolean }[] = [];
  letters.forEach((letter, index) => {
    const last = parts.at(-1);
    if (last !== undefined && last.isFound === isFound[index])
      last.text += letter;
    else parts.push({ text: letter, isFound: isFound[index] as boolean });
  });
  return parts.map((part, index) =>
    part.isFound ? <mark key={index}>{part.text}</mark> : part.text
  );
};

/** Writes a text as the user would: the field's own `onChange` hears it. */
const write = (input: HTMLInputElement, text: string): void => {
  // React keeps the value it wrote itself; the element's own setter goes round it.
  const own = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  ) as { set: (this: HTMLInputElement, value: string) => void };
  own.set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

/** The rows under the field: in the top layer, so that no dialog or card cuts them. */
const Suggestions = ({
  id,
  label,
  anchor,
  rows,
  typed,
  active,
  onTake,
}: {
  id: string;
  label: string;
  anchor: string;
  rows: readonly SuggestOption[];
  /** What is searched: marked in the rows. */
  typed: string;
  active: number;
  onTake: (index: number) => void;
}): ReactElement => {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const shown = list.current;
    // A test's DOM has no top layer: the list is then plain, and there to be found.
    if (shown === null || !("showPopover" in shown)) return;
    shown.setAttribute("popover", "manual");
    shown.showPopover();
  }, []);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <ul
      ref={list}
      id={id}
      role="listbox"
      aria-label={label}
      className="hd-suggest__list"
      style={{ positionAnchor: anchor }}
      // The focus stays in the field: a press on the list is no leaving it.
      onMouseDown={(event) => event.preventDefault()}
    >
      {rows.map((row, index) => (
        <li
          key={row.value}
          id={`${id}-${String(index)}`}
          role="option"
          aria-selected={index === active}
          className="hd-suggest__option"
          onClick={() => onTake(index)}
        >
          <span className="hd-suggest__label">{marked(row.label, typed)}</span>
          {row.description !== undefined && (
            <span className="hd-suggest__detail">
              {marked(row.description, typed)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

/**
 * One field both typed in and picked from (8.32): the registered records open under it while it is
 * typed; pressed, its text is selected and its list opens, the latest ones when it is empty. One picked fills the form (`fillFields`); none
 * picked, the text is a new record's. A `Combobox` holds a record and drops the text of its
 * search; this one keeps what was typed.
 *
 * | Key | |
 * | --- | --- |
 * | Up, Down | open the list, move among its rows |
 * | Enter | takes the row moved to; with none, the form's own |
 * | Tab | takes the row moved to and goes on |
 * | Escape | gives back the text from before the typing and closes the list, not the dialog |
 */
const SuggestField = <Option extends SuggestOption = SuggestOption>({
  label,
  value,
  onChange,
  search,
  onPick,
  newLabel,
  onClear,
  isReadOnly = false,
  ref,
  testId,
  ...control
}: SuggestFieldProps<Option>): ReactElement => {
  const words = useAppKit().labels.templates.suggest;
  const own = useId();
  const list = `${own}-list`;
  // A CSS name takes no colon or guillemet of React's ids.
  const anchor = `--hd-suggest-${own.replaceAll(/[^\w-]/g, "")}`;
  /** The answer to the text in the field; null while the list is closed. */
  const [found, setFound] = useState<readonly Option[] | null>(null);
  const [active, setActive] = useState(-1);
  const field = useRef<HTMLDivElement>(null);
  /** The text from before the typing, for Escape; null while nothing was typed. */
  const before = useRef<string | null>(null);
  /** The press now going on brought the focus: it selects the text. */
  const isEntering = useRef(false);
  /** The last search asked for: an older one's answer is dropped. */
  const asked = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drop = (): number => {
    clearTimeout(timer.current);
    asked.current += 1;
    return asked.current;
  };
  const dropLast = useRef(drop);
  useEffect(() => {
    const last = dropLast.current;
    return () => {
      last();
    };
  }, []);

  const close = (): void => {
    drop();
    setFound(null);
    setActive(-1);
  };
  const ask = (text: string, pause: number): void => {
    if (isReadOnly) return;
    const call = drop();
    setActive(-1);
    const answer = (options: readonly Option[] | null): void => {
      if (call === asked.current) setFound(options);
    };
    timer.current = setTimeout(() => {
      // A search that fails offers nothing: the text can still be typed.
      search(text.trim()).then(answer, () => answer(null));
    }, pause);
  };

  const typed = value.trim();
  const isNew = found?.length === 0 && newLabel !== undefined && typed !== "";
  // The row of a new one has no record behind it.
  const rows: readonly SuggestOption[] = isNew
    ? [{ value: "", label: newLabel(typed) }]
    : (found ?? []);
  const take = (index: number): void => {
    const option = found?.[index];
    close();
    before.current = null;
    // A new one's row picks nothing: what was typed stays as it is.
    if (option !== undefined) onPick(option);
  };

  const isOpen = rows.length > 0;
  const move = (event: KeyboardEvent<HTMLInputElement>): void => {
    const isArrow = event.key === "ArrowDown" || event.key === "ArrowUp";
    if (!isOpen) {
      if (!isArrow) return;
      ask(value, 0);
    } else if (event.key === "ArrowDown") setActive((active + 1) % rows.length);
    else if (event.key === "ArrowUp")
      setActive((active <= 0 ? rows.length : active) - 1);
    else if (event.key === "Escape") {
      const text = before.current;
      if (text !== null) write(event.currentTarget, text);
      before.current = null;
      close();
    } else if (event.key === "Enter" && active !== -1) take(active);
    else {
      // The focus goes on to the next field by itself.
      if (event.key === "Tab" && active !== -1) take(active);
      return;
    }
    event.preventDefault();
    // Escape is the list's here, not the dialog's around it.
    event.stopPropagation();
  };

  return (
    <div ref={field} className="hd-suggest" style={{ anchorName: anchor }}>
      <Input
        {...control}
        ref={ref}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={isOpen ? list : undefined}
        aria-activedescendant={
          active === -1 ? undefined : `${list}-${String(active)}`
        }
        autoComplete="off"
        value={value}
        readOnly={isReadOnly}
        onChange={(event) => {
          before.current ??= value;
          onChange(event.target.value, event);
          ask(event.target.value, PAUSE);
        }}
        onMouseDown={({ currentTarget }) => {
          isEntering.current = document.activeElement !== currentTarget;
        }}
        onClick={({ currentTarget }) => {
          if (isEntering.current) currentTarget.select();
          isEntering.current = false;
          if (!isOpen) ask(value, 0);
        }}
        onKeyDown={move}
        onBlur={() => {
          before.current = null;
          close();
        }}
        data-testid={testId}
      />
      {onClear !== undefined && !isReadOnly && (
        <span className="hd-suggest__clear">
          <IconButton
            type="button"
            size="sm"
            icon={<XLg aria-hidden="true" />}
            label={words.clear(label)}
            onClick={() => {
              onClear();
              field.current?.querySelector("input")?.focus();
            }}
          />
        </span>
      )}
      {isOpen && (
        <Suggestions
          id={list}
          label={label}
          anchor={anchor}
          rows={rows}
          typed={isNew ? "" : typed}
          active={active}
          onTake={take}
        />
      )}
    </div>
  );
};

export type { SuggestFieldProps, SuggestOption };
export { SuggestField };
